package af.heratsalt.erp.data.security

import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import android.util.Base64
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import af.heratsalt.erp.model.CurrencyCode
import af.heratsalt.erp.model.LangCode
import af.heratsalt.erp.model.OperatorSession
import com.google.gson.Gson
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Hardware-backed encrypted credential and preference vault using Android Keystore AES256_GCM.
 * Never writes JWT tokens or PIN hashes to plaintext SharedPreferences or logs.
 */
class SecureVault(context: Context) {
    private val gson = Gson()
    private val prefs: SharedPreferences = run {
        val masterKey = MasterKey.Builder(context.applicationContext)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context.applicationContext,
            "herat_salt_erp_secure_vault",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    fun getJwtToken(): String? = prefs.getString(KEY_JWT, null)

    fun saveJwtToken(token: String?) {
        prefs.edit().apply {
            if (token.isNullOrBlank()) remove(KEY_JWT) else putString(KEY_JWT, token)
        }.apply()
    }

    fun getSession(): OperatorSession? {
        val raw = prefs.getString(KEY_SESSION, null) ?: return null
        return runCatching { gson.fromJson(raw, OperatorSession::class.java) }.getOrNull()
    }

    fun saveSession(session: OperatorSession?) {
        prefs.edit().apply {
            if (session == null) remove(KEY_SESSION) else putString(KEY_SESSION, gson.toJson(session))
        }.apply()
    }

    fun getServerUrl(): String = prefs.getString(KEY_SERVER_URL, DEFAULT_SERVER_URL) ?: DEFAULT_SERVER_URL

    /**
     * Validates server URL to allow HTTPS endpoints or explicit local mine LAN/emulator hosts.
     */
    fun saveServerUrl(rawUrl: String): Boolean {
        val trimmed = rawUrl.trim().trimEnd('/')
        val uri = runCatching { Uri.parse(trimmed) }.getOrNull() ?: return false
        val scheme = uri.scheme?.lowercase() ?: return false
        val host = uri.host?.lowercase() ?: return false
        val allowed = scheme == "https" || (scheme == "http" && isAllowedLocalHost(host))
        if (!allowed) return false
        prefs.edit().putString(KEY_SERVER_URL, "$trimmed/").apply()
        return true
    }

    private fun isAllowedLocalHost(host: String): Boolean {
        return host == "10.0.2.2" ||
            host == "localhost" ||
            host == "127.0.0.1" ||
            host.startsWith("192.168.") ||
            host.startsWith("10.")
    }

    fun getLanguage(): LangCode = LangCode.fromCode(prefs.getString(KEY_LANG, "en"))
    fun saveLanguage(lang: LangCode) = prefs.edit().putString(KEY_LANG, lang.code).apply()

    fun isDarkTheme(): Boolean = prefs.getBoolean(KEY_DARK_THEME, true)
    fun saveDarkTheme(dark: Boolean) = prefs.edit().putBoolean(KEY_DARK_THEME, dark).apply()

    fun getCurrency(): CurrencyCode =
        if (prefs.getString(KEY_CURRENCY, "AFN") == "USD") CurrencyCode.USD else CurrencyCode.AFN

    fun saveCurrency(currency: CurrencyCode) = prefs.edit().putString(KEY_CURRENCY, currency.code).apply()

    fun isBiometricEnabled(): Boolean = prefs.getBoolean(KEY_BIOMETRIC, false)
    fun setBiometricEnabled(enabled: Boolean) = prefs.edit().putBoolean(KEY_BIOMETRIC, enabled).apply()

    fun hasPinConfigured(): Boolean = !prefs.getString(KEY_PIN_HASH, null).isNullOrBlank()

    fun savePin(pin: String) {
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val hash = hashPin(pin, salt)
        prefs.edit()
            .putString(KEY_PIN_SALT, Base64.encodeToString(salt, Base64.NO_WRAP))
            .putString(KEY_PIN_HASH, hash)
            .apply()
    }

    fun clearPin() {
        prefs.edit().remove(KEY_PIN_SALT).remove(KEY_PIN_HASH).apply()
    }

    fun verifyPin(pin: String): Boolean {
        val saltStr = prefs.getString(KEY_PIN_SALT, null) ?: return false
        val storedHash = prefs.getString(KEY_PIN_HASH, null) ?: return false
        val salt = Base64.decode(saltStr, Base64.NO_WRAP)
        val candidate = hashPin(pin, salt)
        return MessageDigest.isEqual(storedHash.toByteArray(), candidate.toByteArray())
    }

    fun clearAuthSession() {
        prefs.edit()
            .remove(KEY_JWT)
            .remove(KEY_SESSION)
            .apply()
    }

    private fun hashPin(pin: String, salt: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256")
        digest.update(salt)
        digest.update(pin.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(digest.digest(), Base64.NO_WRAP)
    }

    companion object {
        private const val KEY_JWT = "jwt_token"
        private const val KEY_SESSION = "operator_session"
        private const val KEY_SERVER_URL = "server_url"
        private const val KEY_LANG = "lang_code"
        private const val KEY_DARK_THEME = "dark_theme"
        private const val KEY_CURRENCY = "currency_code"
        private const val KEY_BIOMETRIC = "biometric_enabled"
        private const val KEY_PIN_SALT = "pin_salt"
        private const val KEY_PIN_HASH = "pin_hash"
        const val DEFAULT_SERVER_URL = "https://erp-eggl.vercel.app/"
    }
}
