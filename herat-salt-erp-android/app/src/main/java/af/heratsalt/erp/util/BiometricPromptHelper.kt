package af.heratsalt.erp.util

import android.content.Context
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity

/**
 * Hardware and enrollment availability for Android BiometricPrompt authentication.
 */
enum class BiometricStatus {
    AVAILABLE,
    NONE_ENROLLED,
    NO_HARDWARE,
    HARDWARE_UNAVAILABLE,
    SECURITY_UPDATE_REQUIRED,
    UNSUPPORTED,
}

/**
 * Strongly typed outcome for a BiometricPrompt authentication challenge.
 */
sealed class BiometricAuthResult {
    data object Succeeded : BiometricAuthResult()
    data object FailedAttempt : BiometricAuthResult()
    data object Cancelled : BiometricAuthResult()
    data class Lockout(val permanent: Boolean, val message: String) : BiometricAuthResult()
    data class Error(val errorCode: Int, val message: String) : BiometricAuthResult()
}

/**
 * Lifecycle-aware wrapper around AndroidX [BiometricPrompt] for securing the initial login
 * sequence and session unlock flows.
 *
 * Defaults to Class 3 ([BiometricManager.Authenticators.BIOMETRIC_STRONG]) authenticators when
 * supported by the device, fails closed on every error/cancellation path, and exposes
 * [cancelAuthentication] so screens can safely tear down active prompts on dispose.
 */
class BiometricPromptHelper(
    private val activity: FragmentActivity,
) {
    private var activePrompt: BiometricPrompt? = null

    fun checkAvailability(requireStrong: Boolean = true): BiometricStatus {
        return checkAvailability(activity, requireStrong)
    }

    fun canAuthenticate(requireStrong: Boolean = true): Boolean {
        return checkAvailability(requireStrong) == BiometricStatus.AVAILABLE
    }

    fun authenticate(
        title: String,
        subtitle: String,
        description: String? = null,
        negativeButtonText: String,
        requireStrong: Boolean = true,
        confirmationRequired: Boolean = true,
        onResult: (BiometricAuthResult) -> Unit,
    ) {
        val status = checkAvailability(requireStrong)
        if (status != BiometricStatus.AVAILABLE) {
            onResult(
                BiometricAuthResult.Error(
                    errorCode = BiometricPrompt.ERROR_HW_NOT_PRESENT,
                    message = unavailabilityMessage(status),
                )
            )
            return
        }

        val authenticators = resolveAllowedAuthenticators(activity, requireStrong)
        val executor = ContextCompat.getMainExecutor(activity)

        val prompt = BiometricPrompt(
            activity,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    activePrompt = null
                    onResult(BiometricAuthResult.Succeeded)
                }

                override fun onAuthenticationFailed() {
                    // Prompt remains visible for retries; notify caller without unlocking.
                    onResult(BiometricAuthResult.FailedAttempt)
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    activePrompt = null
                    onResult(mapErrorCode(errorCode, errString.toString()))
                }
            },
        )

        val infoBuilder = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setNegativeButtonText(negativeButtonText)
            .setAllowedAuthenticators(authenticators)
            .setConfirmationRequired(confirmationRequired)

        if (!description.isNullOrBlank()) {
            infoBuilder.setDescription(description)
        }

        activePrompt = prompt
        prompt.authenticate(infoBuilder.build())
    }

    fun cancelAuthentication() {
        activePrompt?.cancelAuthentication()
        activePrompt = null
    }

    companion object {
        private const val STRONG_ONLY = BiometricManager.Authenticators.BIOMETRIC_STRONG
        private const val STRONG_OR_WEAK =
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK

        fun checkAvailability(context: Context, requireStrong: Boolean = true): BiometricStatus {
            val manager = BiometricManager.from(context)
            val strongResult = manager.canAuthenticate(STRONG_ONLY)
            if (strongResult == BiometricManager.BIOMETRIC_SUCCESS) {
                return BiometricStatus.AVAILABLE
            }
            if (!requireStrong) {
                val fallbackResult = manager.canAuthenticate(STRONG_OR_WEAK)
                return mapStatusCode(fallbackResult)
            }
            return mapStatusCode(strongResult)
        }

        fun resolveAllowedAuthenticators(context: Context, requireStrong: Boolean = true): Int {
            if (requireStrong) return STRONG_ONLY
            val manager = BiometricManager.from(context)
            return if (manager.canAuthenticate(STRONG_ONLY) == BiometricManager.BIOMETRIC_SUCCESS) {
                STRONG_ONLY
            } else {
                STRONG_OR_WEAK
            }
        }

        internal fun mapStatusCode(statusCode: Int): BiometricStatus = when (statusCode) {
            BiometricManager.BIOMETRIC_SUCCESS -> BiometricStatus.AVAILABLE
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> BiometricStatus.NONE_ENROLLED
            BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> BiometricStatus.NO_HARDWARE
            BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE -> BiometricStatus.HARDWARE_UNAVAILABLE
            BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED -> BiometricStatus.SECURITY_UPDATE_REQUIRED
            else -> BiometricStatus.UNSUPPORTED
        }

        internal fun mapErrorCode(errorCode: Int, message: String): BiometricAuthResult = when (errorCode) {
            BiometricPrompt.ERROR_USER_CANCELED,
            BiometricPrompt.ERROR_NEGATIVE_BUTTON,
            BiometricPrompt.ERROR_CANCELED,
            -> BiometricAuthResult.Cancelled

            BiometricPrompt.ERROR_LOCKOUT -> BiometricAuthResult.Lockout(
                permanent = false,
                message = message.ifBlank { "Too many failed biometric attempts. Try again shortly." },
            )

            BiometricPrompt.ERROR_LOCKOUT_PERMANENT -> BiometricAuthResult.Lockout(
                permanent = true,
                message = message.ifBlank { "Biometric authentication is locked. Unlock your device with PIN/password first." },
            )

            else -> BiometricAuthResult.Error(
                errorCode = errorCode,
                message = message.ifBlank { "Biometric authentication failed." },
            )
        }

        fun unavailabilityMessage(status: BiometricStatus): String = when (status) {
            BiometricStatus.AVAILABLE -> ""
            BiometricStatus.NONE_ENROLLED -> "No fingerprint or face biometric is enrolled on this device."
            BiometricStatus.NO_HARDWARE -> "This device does not have biometric hardware."
            BiometricStatus.HARDWARE_UNAVAILABLE -> "Biometric sensor is currently unavailable."
            BiometricStatus.SECURITY_UPDATE_REQUIRED -> "A device security update is required for biometric authentication."
            BiometricStatus.UNSUPPORTED -> "Biometric authentication is not supported on this device."
        }
    }
}
