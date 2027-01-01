# Keep Expo native module & Rust JNI bridge signatures intact under R8 minification
-keep class expo.modules.ytdlpbridge.** { *; }
-keepclasseswithmembernames class expo.modules.ytdlpbridge.RustMediaCore {
    native <methods>;
}

# Keep youtubedl-android, bundled FFmpeg, and reflective unzip/JSON dependencies under R8
-keep class com.yausername.** { *; }
-keep class org.apache.commons.compress.** { *; }
-keep class * implements org.apache.commons.compress.archivers.zip.ZipExtraField { *; }
-keep class org.apache.commons.io.** { *; }
-keep class com.fasterxml.jackson.** { *; }
-dontwarn org.apache.commons.compress.**
-dontwarn org.apache.commons.io.**
-dontwarn com.fasterxml.jackson.**
