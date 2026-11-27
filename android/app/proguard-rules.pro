# Gson models and Room type-converters are reflection-based; keep them obvious.
-keepattributes Signature, InnerClasses, EnclosingMethod, *Annotation*
-keep class com.anitracker.app.data.remote.dto.** { *; }
