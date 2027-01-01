use crate::{Digest, Engine, Library, PathBuf, Sha256, STANDARD};
use image::ImageDecoder;
use reqwest::{redirect::Policy, Client, Url};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    io::{Cursor, Read},
    time::Duration,
};
use tauri::State;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Config {
    base_url: String,
    model: String,
    api_key: String,
}

#[derive(Deserialize)]
pub struct Input {
    path: PathBuf,
    hash: String,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct ResultText {
    pub description: String,
    #[serde(default)]
    pub labels: Vec<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomAnalysis {
    pub base_url: String,
    pub model: String,
    pub result: ResultText,
}

fn endpoint(base: &str) -> Result<Url, String> {
    let mut url = Url::parse(base).map_err(|_| "Invalid Base URL")?;
    let loopback = url.host_str().is_some_and(|host| {
        host == "localhost"
            || host
                .trim_matches(['[', ']'])
                .parse::<std::net::IpAddr>()
                .is_ok_and(|ip| ip.is_loopback())
    });
    if url.host().is_none()
        || !(url.scheme() == "https" || url.scheme() == "http" && loopback)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(
            "Use HTTPS or a local loopback HTTP Base URL without credentials, query or fragment"
                .into(),
        );
    }
    let path = url.path().trim_end_matches('/');
    if let Some(endpoint_path) = path.strip_suffix("/chat/completions") {
        let endpoint_path = format!("{endpoint_path}/chat/completions");
        url.set_path(&endpoint_path);
        return Ok(url);
    }
    if path.is_empty() {
        url.set_path("/v1");
    }
    url.path_segments_mut()
        .map_err(|_| "Invalid Base URL")?
        .pop_if_empty()
        .extend(["chat", "completions"]);
    Ok(url)
}

fn image_data(input: Input) -> Result<Value, String> {
    let file = std::fs::File::open(input.path).map_err(|_| "图片读取失败")?;
    let mut bytes = Vec::new();
    const MAX_BYTES: u64 = 100 * 1024 * 1024;
    file.take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "图片读取失败")?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err("Image exceeds the 100 MiB input limit".into());
    }
    if format!("{:x}", Sha256::digest(&bytes)) != input.hash {
        return Err("图片索引已变化，请重新扫描".into());
    }
    let mut reader = image::ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| "图片读取失败")?;
    let mut limits = image::Limits::default();
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let mut decoder = reader.into_decoder().map_err(|_| "图片读取失败")?;
    let orientation = decoder.orientation().map_err(|_| "图片读取失败")?;
    let mut photo = image::DynamicImage::from_decoder(decoder).map_err(|_| "图片读取失败")?;
    photo.apply_orientation(orientation);
    let photo = photo.thumbnail(1600, 1600).to_rgb8();
    jpeg_data(&photo)
}

fn jpeg_data(photo: &image::RgbImage) -> Result<Value, String> {
    let mut jpeg = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 88)
        .encode_image(photo)
        .map_err(|_| "图片读取失败")?;
    Ok(json!({"type": "image_url", "image_url": {
        "url": format!("data:image/jpeg;base64,{}", STANDARD.encode(jpeg))
    }}))
}

fn parse_analysis(text: &str) -> ResultText {
    let text = text.trim();
    let text = text
        .strip_prefix("```json")
        .or_else(|| text.strip_prefix("```"))
        .and_then(|text| text.trim_end().strip_suffix("```"))
        .unwrap_or(text);
    let mut result = serde_json::from_str::<ResultText>(text).unwrap_or_else(|_| ResultText {
        description: text.to_string(),
        labels: vec![],
    });
    if result.description.trim().is_empty() {
        result.description = text.to_string();
    }
    result.description = result.description.trim().chars().take(3000).collect();
    result.labels = result
        .labels
        .into_iter()
        .map(|label| label.trim().chars().take(60).collect::<String>())
        .filter(|label| !label.is_empty() && label != "二维码")
        .take(12)
        .collect();
    result.labels.sort();
    result.labels.dedup();
    result
}

#[tauri::command]
pub async fn custom_vision(
    state: State<'_, Library>,
    config: Config,
    images: Vec<Input>,
    language: String,
) -> Result<ResultText, String> {
    let url = endpoint(&config.base_url)?;
    if config.model.trim().is_empty() || !(1..=2).contains(&images.len()) {
        return Err("A model and one or two photos are required".into());
    }
    {
        let index = state.files.lock().unwrap();
        for input in &images {
            let photo = index.get(&input.path).ok_or("图片未入库")?;
            if photo.hash != input.hash {
                return Err("图片索引已变化，请重新扫描".into());
            }
        }
    }
    let comparison = images.len() == 2;
    let prompt = if comparison {
        "Compare the first (left) and second (right) images in display order. Describe visible differences, assess apparent sharpness, exposure and composition, and recommend which to keep with reasons, or say if there is no clear preference. Mention any uncertainty. Respond in plain text."
    } else {
        r#"Describe this image and suggest up to 8 short visual category labels. Return only JSON: {"description":"...","labels":["..."]}. Avoid guesses about identity."#
    };
    let language = if language == "en" {
        "English"
    } else {
        "Simplified Chinese"
    };
    let content = tauri::async_runtime::spawn_blocking(move || {
        let mut content =
            vec![json!({"type": "text", "text": format!("{prompt} Reply in {language}.")})];
        for input in images {
            content.push(image_data(input)?);
        }
        Ok::<_, String>(content)
    })
    .await
    .map_err(|_| "Image preparation failed")??;
    let text = complete(url, &config, content).await?;
    if comparison {
        Ok(ResultText {
            description: text.chars().take(6000).collect(),
            labels: vec![],
        })
    } else {
        Ok(parse_analysis(&text))
    }
}

#[tauri::command]
pub async fn test_custom_vision(config: Config) -> Result<(), String> {
    let url = endpoint(&config.base_url)?;
    if config.model.trim().is_empty() {
        return Err("A model and one or two photos are required".into());
    }
    let sample = image::RgbImage::from_pixel(256, 256, image::Rgb([35, 105, 190]));
    let content = vec![
        json!({"type": "text", "text": "What is the dominant color of this image? Reply in one word."}),
        jpeg_data(&sample)?,
    ];
    complete(url, &config, content).await?;
    Ok(())
}

async fn complete(url: Url, config: &Config, content: Vec<Value>) -> Result<String, String> {
    // The updater also uses ring, but may not have made a request yet.
    let _ = rustls::crypto::ring::default_provider().install_default();
    let mut client = Client::builder()
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(120));
    if url.scheme() == "http" {
        client = client.no_proxy();
    }
    let client = client
        .build()
        .map_err(|_| "Could not create the vision API client")?;
    let request = client.post(url).json(&json!({
        "model": config.model.trim(),
        "stream": false,
        "messages": [{"role": "user", "content": content}]
    }));
    let request = if config.api_key.is_empty() {
        request
    } else {
        request.bearer_auth(&config.api_key)
    };
    let response = request.send().await.map_err(|error| {
        if error.is_timeout() {
            "Vision API request timed out"
        } else {
            "Could not connect to the vision API"
        }
    })?;
    if !response.status().is_success() {
        return Err(format!(
            "Vision API returned HTTP {}",
            response.status().as_u16()
        ));
    }
    let mut response = response;
    let mut body = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "Could not read the vision API response")?
    {
        if body.len() + chunk.len() > 1024 * 1024 {
            return Err("Vision API response exceeded 1 MiB".into());
        }
        body.extend_from_slice(&chunk);
    }
    let payload: Value =
        serde_json::from_slice(&body).map_err(|_| "Invalid vision API response")?;
    if payload.get("error").is_some_and(|error| !error.is_null()) {
        return Err("The vision API reported an error".into());
    }
    let message = &payload["choices"][0]["message"];
    let content = &message["content"];
    let text = match content {
        Value::String(text) => text.clone(),
        Value::Array(parts) => parts
            .iter()
            .filter_map(|part| part["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n"),
        _ => String::new(),
    };
    let text = text.trim();
    if text.is_empty() {
        return Err(if message["refusal"]
            .as_str()
            .is_some_and(|refusal| !refusal.trim().is_empty())
        {
            "The model declined to analyze the image"
        } else {
            "The model returned no text"
        }
        .into());
    }
    Ok(text.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn routes_to_chat_completions_under_the_configured_base() {
        assert_eq!(
            endpoint("http://127.0.0.1:11434/v1/").unwrap().as_str(),
            "http://127.0.0.1:11434/v1/chat/completions"
        );
        assert_eq!(
            endpoint("https://example.com/custom/v1").unwrap().as_str(),
            "https://example.com/custom/v1/chat/completions"
        );
        assert_eq!(
            endpoint("https://example.com").unwrap().as_str(),
            "https://example.com/v1/chat/completions"
        );
        assert_eq!(
            endpoint("https://example.com/v1/chat/completions/")
                .unwrap()
                .as_str(),
            "https://example.com/v1/chat/completions"
        );
        for base in [
            "http://example.com/v1",
            "https://user:secret@example.com/v1",
            "https://example.com/v1?key=secret",
        ] {
            assert!(endpoint(base).is_err());
        }
    }

    #[test]
    fn sends_an_authenticated_image_request_and_reads_content_parts() {
        use std::{
            io::{BufRead, BufReader, Write},
            net::TcpListener,
        };
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let config = Config {
            base_url: format!("http://{}/v1", listener.local_addr().unwrap()),
            model: "vision-test".into(),
            api_key: "sample-key".into(),
        };
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            stream
                .set_read_timeout(Some(Duration::from_secs(5)))
                .unwrap();
            let mut input = BufReader::new(&mut stream);
            let mut headers = String::new();
            loop {
                let mut line = String::new();
                assert_ne!(input.read_line(&mut line).unwrap(), 0);
                if line == "\r\n" {
                    break;
                }
                headers.push_str(&line);
            }
            let headers = headers.to_ascii_lowercase();
            assert!(headers.starts_with("post /v1/chat/completions http/1.1"));
            assert!(headers.contains("authorization: bearer sample-key"));
            let len = headers
                .lines()
                .find_map(|line| line.strip_prefix("content-length: "))
                .unwrap()
                .parse::<usize>()
                .unwrap();
            let mut bytes = vec![0; len];
            input.read_exact(&mut bytes).unwrap();
            let body: Value = serde_json::from_slice(&bytes).unwrap();
            assert_eq!(body["model"], "vision-test");
            let image = body["messages"][0]["content"][0]["image_url"]["url"]
                .as_str()
                .unwrap();
            let jpeg = STANDARD
                .decode(image.strip_prefix("data:image/jpeg;base64,").unwrap())
                .unwrap();
            assert_eq!(image::load_from_memory(&jpeg).unwrap().width(), 256);
            let response =
                r#"{"choices":[{"message":{"content":[{"type":"text","text":"blue"}]}}]}"#;
            write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", response.len(), response).unwrap();
        });
        let sample = image::RgbImage::from_pixel(256, 256, image::Rgb([20, 40, 200]));
        let text = tauri::async_runtime::block_on(complete(
            endpoint(&config.base_url).unwrap(),
            &config,
            vec![jpeg_data(&sample).unwrap()],
        ))
        .unwrap();
        server.join().unwrap();
        assert_eq!(text, "blue");
    }

    #[test]
    fn parses_fenced_analysis_without_creating_local_qr_tags() {
        let result = parse_analysis("```json\n{\"description\":\" A photo \",\"labels\":[\"outdoors\",\" outdoors \",\"二维码\",\"\"]}\n```");
        assert_eq!(result.description, "A photo");
        assert_eq!(result.labels, ["outdoors"]);
        assert_eq!(parse_analysis("plain text").description, "plain text");
        assert!(parse_analysis(r#"{"description":"A photo"}"#)
            .labels
            .is_empty());
    }
}
