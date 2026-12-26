plugins { id("com.android.application") }

android {
    namespace = "org.kavach.sos"
    compileSdk = 36
    defaultConfig {
        applicationId = "org.kavach.sos"
        minSdk = 27
        targetSdk = 34
        versionCode = 1
        versionName = "0.1"
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    lint { abortOnError = false }
    testOptions { unitTests { isIncludeAndroidResources = true; all { it.systemProperty("robolectric.graphicsMode", "NATIVE"); it.maxHeapSize = "1500m"; it.testLogging { showStandardStreams = true } } } }
}
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1") // draws the real screens on the computer
}
