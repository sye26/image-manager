use image::{DynamicImage, GenericImageView};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Dominant {
    pub name: String,
    pub hex: String,
}

// Keep the same HSV boundaries as the browser preview in colors.ts.
fn family(r: u8, g: u8, b: u8) -> &'static str {
    let (r, g, b) = (i32::from(r), i32::from(g), i32::from(b));
    let hi = r.max(g).max(b);
    let lo = r.min(g).min(b);
    let delta = hi - lo;
    if hi <= 35 {
        return "黑色";
    }
    if lo >= 222 && delta <= 30 {
        return "白色";
    }
    if delta * 100 <= hi * 13 {
        return "灰色";
    }
    let hue = if hi == r {
        60 * (g - b) / delta + 360
    } else if hi == g {
        120 + 60 * (b - r) / delta
    } else {
        240 + 60 * (r - g) / delta
    } % 360;
    match hue {
        12..=44 if hi < 177 => "棕色",
        0..=14 | 340..=359 if hi >= 190 && delta * 100 < hi * 52 => "粉色",
        0..=14 | 340..=359 => "红色",
        15..=44 => "橙色",
        45..=69 => "黄色",
        70..=164 => "绿色",
        165..=194 => "青色",
        195..=254 => "蓝色",
        255..=294 => "紫色",
        _ => "粉色",
    }
}

pub fn sample(im: &DynamicImage) -> Dominant {
    let (w, h) = im.dimensions();
    let (cols, rows) = (w.min(80), h.min(80));
    let center = |i: u32, length: u32, count: u32| {
        (u64::from(2 * i + 1) * u64::from(length) / u64::from(2 * count)) as u32
    };
    // Retain the first sampled family on ties. Weight the mean by opacity.
    let mut bins: Vec<(&str, [u32; 4])> = Vec::new();
    for y in 0..rows {
        for x in 0..cols {
            let [r, g, b, a] = im.get_pixel(center(x, w, cols), center(y, h, rows)).0;
            if a == 0 {
                continue;
            }
            let name = family(r, g, b);
            let index = bins.iter().position(|v| v.0 == name).unwrap_or_else(|| {
                bins.push((name, [0; 4]));
                bins.len() - 1
            });
            let bin = &mut bins[index].1;
            let weight = u32::from(a);
            bin[0] += weight;
            bin[1] += weight * u32::from(r);
            bin[2] += weight * u32::from(g);
            bin[3] += weight * u32::from(b);
        }
    }
    let Some((name, [n, r, g, b])) = bins.into_iter().rev().max_by_key(|v| v.1[0]) else {
        return Dominant {
            name: "透明".into(),
            hex: String::new(),
        };
    };
    let mean = |v| (v + n / 2) / n;
    Dominant {
        name: name.into(),
        hex: format!("#{:02X}{:02X}{:02X}", mean(r), mean(g), mean(b)),
    }
}

pub fn backfill(path: &Path, thumb: &Path) -> Option<Dominant> {
    // Cached previews are JPEG and have lost the original alpha channel.
    if matches!(
        image::ImageFormat::from_path(path),
        Ok(image::ImageFormat::Jpeg)
    ) {
        if let Ok(im) = image::open(thumb) {
            return Some(sample(&im));
        }
    }
    let im = image::ImageReader::open(path)
        .ok()?
        .with_guessed_format()
        .ok()?
        .decode()
        .ok()?;
    Some(sample(&im))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dominant_ignores_transparent_background_and_weights_visible_area() {
        let mut im = image::RgbaImage::new(6, 1);
        let classify = |im: &image::RgbaImage| sample(&DynamicImage::ImageRgba8(im.clone()));
        assert_eq!(classify(&im).name, "透明");
        im.put_pixel(0, 0, image::Rgba([255, 0, 0, 255]));
        im.put_pixel(1, 0, image::Rgba([0, 200, 0, 110]));
        im.put_pixel(2, 0, image::Rgba([0, 240, 0, 110]));
        assert_eq!(classify(&im).name, "红色");
        im.put_pixel(3, 0, image::Rgba([0, 220, 0, 255]));
        assert_eq!(classify(&im).hex, "#00DC00");
        assert_eq!(classify(&im).name, "绿色");
    }
    #[test]
    fn color_families() {
        for (rgb, name) in [
            ([255, 255, 255], "白色"),
            ([0, 0, 0], "黑色"),
            ([160, 160, 160], "灰色"),
            ([230, 0, 20], "红色"),
            ([255, 165, 0], "橙色"),
            ([255, 220, 0], "黄色"),
            ([0, 128, 0], "绿色"),
            ([0, 255, 255], "青色"),
            ([0, 0, 255], "蓝色"),
            ([128, 0, 255], "紫色"),
            ([255, 180, 200], "粉色"),
            ([145, 76, 28], "棕色"),
        ] {
            let [r, g, b] = rgb;
            assert_eq!(family(r, g, b), name);
        }
    }
}
