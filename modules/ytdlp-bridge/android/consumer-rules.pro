# Keep Expo native module & Rust JNI bridge signatures intact under R8 minification
-keep class expo.modules.ytdlpbridge.** { *; }
-keepclasseswithmembernames class expo.modules.ytdlpbridge.RustMediaCore {
    native <methods>;
}

# Keep youtubedl-android and bundled FFmpeg classes intact under R8
-keep class com.yausername.** { *; }
-keep class org.apache.commons.io.** { *; }
