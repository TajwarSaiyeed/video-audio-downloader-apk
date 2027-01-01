use jni::objects::{JClass, JString};
use jni::sys::{jint, jstring};
use jni::JNIEnv;
use serde::{Deserialize, Serialize};
use url::Url;

const CORE_VERSION: &str = "0.1.0-rust";

const TRACKING_PARAMS: &[&str] = &[
    "si",
    "igsh",
    "igshid",
    "fbclid",
    "gclid",
    "mc_cid",
    "mc_eid",
    "feature",
    "pp",
    "ref_src",
    "ref_url",
    "s",
    "is_from_webapp",
    "sender_device",
    "web_id",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UrlAnalysis {
    pub valid: bool,
    pub cleaned_url: String,
    pub platform: String,
    pub host: String,
    pub stripped_params: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProgressTick {
    pub phase: String,
    pub percent: f64,
    pub total_size: String,
    pub speed: String,
    pub eta: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawFormat {
    pub format_id: String,
    pub ext: String,
    pub height: Option<u32>,
    pub vcodec: Option<String>,
    pub acodec: Option<String>,
    pub filesize: Option<u64>,
    pub tbr: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FormatRecommendation {
    pub format_selector: String,
    pub sort_spec: String,
    pub estimated_label: String,
    pub matched_format_id: Option<String>,
}

/// Extracts the first HTTP(S) URL from arbitrary Android share text, strips tracking parameters,
/// and classifies the source platform.
pub fn normalize_and_classify_url(raw: &str) -> UrlAnalysis {
    let candidate = extract_first_url(raw);
    let parsed = match candidate.and_then(|s| Url::parse(&s).ok()) {
        Some(u) if u.scheme() == "http" || u.scheme() == "https" => u,
        _ => {
            return UrlAnalysis {
                valid: false,
                cleaned_url: raw.trim().to_string(),
                platform: "unknown".to_string(),
                host: String::new(),
                stripped_params: 0,
            }
        }
    };

    let host = parsed.host_str().unwrap_or_default().to_lowercase();
    let platform = classify_platform(&host).to_string();

    let mut cleaned = parsed.clone();
    let mut stripped = 0usize;
    let kept_pairs: Vec<(String, String)> = parsed
        .query_pairs()
        .filter_map(|(k, v)| {
            let lower = k.to_lowercase();
            let is_tracker = lower.starts_with("utm_")
                || TRACKING_PARAMS.iter().any(|p| *p == lower.as_str());
            if is_tracker {
                stripped += 1;
                None
            } else {
                Some((k.into_owned(), v.into_owned()))
            }
        })
        .collect();

    if kept_pairs.is_empty() {
        cleaned.set_query(None);
    } else {
        let mut serializer = cleaned.query_pairs_mut();
        serializer.clear();
        for (k, v) in kept_pairs {
            serializer.append_pair(&k, &v);
        }
    }

    UrlAnalysis {
        valid: true,
        cleaned_url: cleaned.to_string(),
        platform,
        host,
        stripped_params: stripped,
    }
}

fn extract_first_url(raw: &str) -> Option<String> {
    for token in raw.split_whitespace() {
        let trimmed = token.trim_matches(|c: char| {
            matches!(c, '"' | '\'' | '(' | ')' | '[' | ']' | '<' | '>' | ',' | ';')
        });
        if trimmed.starts_with("https://") || trimmed.starts_with("http://") {
            return Some(trimmed.trim_end_matches('.').to_string());
        }
    }
    None
}

fn classify_platform(host: &str) -> &'static str {
    let h = host.trim_start_matches("www.").trim_start_matches("m.");
    if h == "youtu.be" || h.ends_with("youtube.com") || h.ends_with("youtube-nocookie.com") {
        "youtube"
    } else if h.ends_with("instagram.com") || h == "instagr.am" {
        "instagram"
    } else if h.ends_with("tiktok.com") {
        "tiktok"
    } else if h.ends_with("facebook.com") || h == "fb.watch" || h == "fb.com" {
        "facebook"
    } else if h == "x.com" || h.ends_with("twitter.com") || h == "t.co" {
        "x"
    } else if h.ends_with("vimeo.com") {
        "vimeo"
    } else if h.ends_with("reddit.com") || h == "redd.it" || h == "v.redd.it" {
        "reddit"
    } else if h.ends_with("soundcloud.com") {
        "soundcloud"
    } else if h.ends_with("pinterest.com") || h == "pin.it" {
        "pinterest"
    } else {
        "other"
    }
}

/// Parses a single stdout line emitted by yt-dlp into structured progress fields.
pub fn parse_ytdlp_progress(line: &str) -> ProgressTick {
    let trimmed = line.trim();
    if trimmed.starts_with("[ExtractAudio]") || trimmed.starts_with("[ffmpeg]") {
        return ProgressTick {
            phase: "converting".to_string(),
            percent: 96.0,
            total_size: String::new(),
            speed: String::new(),
            eta: String::new(),
        };
    }
    if trimmed.starts_with("[Merger]") || trimmed.starts_with("[Fixup") {
        return ProgressTick {
            phase: "merging".to_string(),
            percent: 95.0,
            total_size: String::new(),
            speed: String::new(),
            eta: String::new(),
        };
    }
    if trimmed.starts_with("[EmbedThumbnail]") || trimmed.starts_with("[Metadata]") {
        return ProgressTick {
            phase: "finalizing".to_string(),
            percent: 98.0,
            total_size: String::new(),
            speed: String::new(),
            eta: String::new(),
        };
    }

    let mut percent = -1.0f64;
    let mut total_size = String::new();
    let mut speed = String::new();
    let mut eta = String::new();

    if trimmed.contains("[download]") {
        let tokens: Vec<&str> = trimmed.split_whitespace().collect();
        for i in 0..tokens.len() {
            let tok = tokens[i];
            if tok.ends_with('%') && percent < 0.0 {
                if let Ok(val) = tok.trim_end_matches('%').parse::<f64>() {
                    percent = val.clamp(0.0, 100.0);
                }
            } else if tok == "of" && i + 1 < tokens.len() {
                let next = tokens[i + 1];
                if next == "~" && i + 2 < tokens.len() {
                    total_size = tokens[i + 2].to_string();
                } else {
                    total_size = next.trim_start_matches('~').to_string();
                }
            } else if tok == "at" && i + 1 < tokens.len() {
                let candidate = tokens[i + 1];
                if candidate != "Unknown" {
                    speed = candidate.to_string();
                }
            } else if tok == "ETA" && i + 1 < tokens.len() {
                let candidate = tokens[i + 1];
                if candidate != "Unknown" {
                    eta = candidate.to_string();
                }
            }
        }
    }

    let phase = if percent >= 100.0 {
        "merging"
    } else if percent >= 0.0 {
        "downloading"
    } else {
        "preparing"
    };

    ProgressTick {
        phase: phase.to_string(),
        percent,
        total_size,
        speed,
        eta,
    }
}

/// Sanitizes arbitrary media titles into clean Android FAT32/exFAT-safe filenames.
pub fn sanitize_filename(title: &str, max_len: usize) -> String {
    let cap = max_len.clamp(12, 120);
    let mut out = String::with_capacity(cap);
    let mut prev_space = true;

    for ch in title.chars() {
        let forbidden = matches!(
            ch,
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' | '\0'..='\x1f'
        );
        if forbidden {
            if !prev_space {
                out.push(' ');
                prev_space = true;
            }
            continue;
        }
        if ch.is_whitespace() {
            if !prev_space {
                out.push(' ');
                prev_space = true;
            }
            continue;
        }
        if out.chars().count() >= cap {
            break;
        }
        out.push(ch);
        prev_space = false;
    }

    let trimmed = out.trim().trim_matches('.').trim();
    if trimmed.is_empty() {
        "vidsave_media".to_string()
    } else {
        trimmed.to_string()
    }
}

/// Selects the optimal compact yt-dlp format selector & sort specification for offline playback.
pub fn pick_offline_format(formats: &[RawFormat], preset: &str) -> FormatRecommendation {
    match preset {
        "audio_mp3_128" | "audio_mp3_320" | "audio_m4a_128" => {
            let best_audio = formats
                .iter()
                .filter(|f| f.vcodec.as_deref() == Some("none") && f.acodec.as_deref() != Some("none"))
                .min_by_key(|f| f.filesize.unwrap_or(u64::MAX))
                .map(|f| f.format_id.clone());

            return FormatRecommendation {
                format_selector: "bestaudio[ext=m4a]/bestaudio/best".to_string(),
                sort_spec: "abr,acodec:aac,ext:m4a".to_string(),
                estimated_label: if preset == "audio_mp3_320" {
                    "MP3 320 kbps"
                } else if preset == "audio_m4a_128" {
                    "M4A 128 kbps"
                } else {
                    "MP3 128 kbps"
                }
                .to_string(),
                matched_format_id: best_audio,
            };
        }
        _ => {}
    }

    let max_height: u32 = match preset {
        "video_360" => 360,
        "video_480" => 480,
        "video_720" => 720,
        "video_1080" => 1080,
        _ => 480,
    };

    let matched = formats
        .iter()
        .filter(|f| {
            let h = f.height.unwrap_or(0);
            h > 0 && h <= max_height && f.vcodec.as_deref() != Some("none")
        })
        .max_by(|a, b| {
            let a_h264 = a.vcodec.as_deref().unwrap_or("").starts_with("avc");
            let b_h264 = b.vcodec.as_deref().unwrap_or("").starts_with("avc");
            let a_score = (a.height.unwrap_or(0) * 10) + if a_h264 { 5 } else { 0 };
            let b_score = (b.height.unwrap_or(0) * 10) + if b_h264 { 5 } else { 0 };
            a_score.cmp(&b_score)
        })
        .map(|f| f.format_id.clone());

    FormatRecommendation {
        format_selector: format!(
            "bv*[height<={h}][vcodec^=avc1]+ba[ext=m4a]/bv*[height<={h}][ext=mp4]+ba[ext=m4a]/b[height<={h}][ext=mp4]/bv*[height<={h}]+ba/b[height<={h}]/best",
            h = max_height
        ),
        sort_spec: format!("res:{h},vcodec:h264,acodec:aac,ext:mp4:m4a", h = max_height),
        estimated_label: format!("MP4 {}p H.264", max_height),
        matched_format_id: matched,
    }
}

fn to_jstring(env: &mut JNIEnv, value: &str) -> jstring {
    env.new_string(value)
        .map(|s| s.into_raw())
        .unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_expo_modules_ytdlpbridge_RustMediaCore_nativeVersion(
    mut env: JNIEnv,
    _class: JClass,
) -> jstring {
    to_jstring(&mut env, CORE_VERSION)
}

#[no_mangle]
pub extern "system" fn Java_expo_modules_ytdlpbridge_RustMediaCore_nativeNormalizeUrl(
    mut env: JNIEnv,
    _class: JClass,
    raw_url: JString,
) -> jstring {
    let input: String = env
        .get_string(&raw_url)
        .map(|s| s.into())
        .unwrap_or_default();
    let result = normalize_and_classify_url(&input);
    let json = serde_json::to_string(&result).unwrap_or_else(|_| "{}".to_string());
    to_jstring(&mut env, &json)
}

#[no_mangle]
pub extern "system" fn Java_expo_modules_ytdlpbridge_RustMediaCore_nativeParseProgress(
    mut env: JNIEnv,
    _class: JClass,
    line: JString,
) -> jstring {
    let input: String = env.get_string(&line).map(|s| s.into()).unwrap_or_default();
    let tick = parse_ytdlp_progress(&input);
    let json = serde_json::to_string(&tick).unwrap_or_else(|_| "{}".to_string());
    to_jstring(&mut env, &json)
}

#[no_mangle]
pub extern "system" fn Java_expo_modules_ytdlpbridge_RustMediaCore_nativeSanitizeFilename(
    mut env: JNIEnv,
    _class: JClass,
    title: JString,
    max_len: jint,
) -> jstring {
    let input: String = env.get_string(&title).map(|s| s.into()).unwrap_or_default();
    let safe = sanitize_filename(&input, max_len.max(12) as usize);
    to_jstring(&mut env, &safe)
}

#[no_mangle]
pub extern "system" fn Java_expo_modules_ytdlpbridge_RustMediaCore_nativePickOfflineFormat(
    mut env: JNIEnv,
    _class: JClass,
    formats_json: JString,
    preset: JString,
) -> jstring {
    let raw_formats: String = env
        .get_string(&formats_json)
        .map(|s| s.into())
        .unwrap_or_else(|_| "[]".to_string());
    let preset_str: String = env
        .get_string(&preset)
        .map(|s| s.into())
        .unwrap_or_else(|_| "video_480".to_string());
    let parsed: Vec<RawFormat> = serde_json::from_str(&raw_formats).unwrap_or_default();
    let rec = pick_offline_format(&parsed, &preset_str);
    let json = serde_json::to_string(&rec).unwrap_or_else(|_| "{}".to_string());
    to_jstring(&mut env, &json)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_and_cleans_youtube_share_text() {
        let raw = "Watch this lecture: https://youtu.be/dQw4w9WgXcQ?si=abc123&utm_source=share";
        let res = normalize_and_classify_url(raw);
        assert!(res.valid);
        assert_eq!(res.platform, "youtube");
        assert_eq!(res.cleaned_url, "https://youtu.be/dQw4w9WgXcQ");
        assert_eq!(res.stripped_params, 2);
    }

    #[test]
    fn preserves_watch_v_parameter_and_strips_trackers() {
        let raw = "https://www.youtube.com/watch?v=abc12345678&si=trackme&feature=shared";
        let res = normalize_and_classify_url(raw);
        assert!(res.valid);
        assert_eq!(res.cleaned_url, "https://www.youtube.com/watch?v=abc12345678");
        assert_eq!(res.stripped_params, 2);
    }

    #[test]
    fn classifies_instagram_reel_and_strips_igsh() {
        let raw = "https://www.instagram.com/reel/C8xYz123/?igsh=MzRlODBiNWFlZA==";
        let res = normalize_and_classify_url(raw);
        assert!(res.valid);
        assert_eq!(res.platform, "instagram");
        assert_eq!(res.cleaned_url, "https://www.instagram.com/reel/C8xYz123/");
    }

    #[test]
    fn parses_ytdlp_download_progress_line() {
        let line = "[download]  42.8% of ~  14.20MiB at    2.45MiB/s ETA 00:04";
        let tick = parse_ytdlp_progress(line);
        assert_eq!(tick.phase, "downloading");
        assert!((tick.percent - 42.8).abs() < 0.01);
        assert_eq!(tick.total_size, "14.20MiB");
        assert_eq!(tick.speed, "2.45MiB/s");
        assert_eq!(tick.eta, "00:04");
    }

    #[test]
    fn parses_ffmpeg_extract_audio_phase() {
        let tick = parse_ytdlp_progress("[ExtractAudio] Destination: track.mp3");
        assert_eq!(tick.phase, "converting");
        assert!(tick.percent > 90.0);
    }

    #[test]
    fn sanitizes_unsafe_android_filenames() {
        let clean = sanitize_filename("  Part 1: Rust / Android? *Live*  ", 40);
        assert_eq!(clean, "Part 1 Rust Android Live");
    }

    #[test]
    fn prefers_h264_for_compact_offline_preset() {
        let formats = vec![
            RawFormat {
                format_id: "244".into(),
                ext: "webm".into(),
                height: Some(480),
                vcodec: Some("vp9".into()),
                acodec: Some("none".into()),
                filesize: Some(9_000_000),
                tbr: Some(600.0),
            },
            RawFormat {
                format_id: "135".into(),
                ext: "mp4".into(),
                height: Some(480),
                vcodec: Some("avc1.4d401e".into()),
                acodec: Some("none".into()),
                filesize: Some(10_000_000),
                tbr: Some(650.0),
            },
        ];
        let rec = pick_offline_format(&formats, "video_480");
        assert_eq!(rec.matched_format_id.as_deref(), Some("135"));
        assert!(rec.format_selector.contains("height<=480"));
    }
}
