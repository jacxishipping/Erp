package af.heratsalt.erp.util

import android.content.Context
import androidx.fragment.app.FragmentActivity

/**
 * Compatibility facade delegating to [BiometricPromptHelper].
 */
object BiometricHelper {
    fun canAuthenticate(context: Context): Boolean {
        return BiometricPromptHelper.checkAvailability(context, requireStrong = false) ==
            BiometricStatus.AVAILABLE
    }

    fun promptBiometric(
        activity: FragmentActivity,
        title: String,
        subtitle: String,
        negativeButtonText: String,
        onSuccess: () -> Unit,
        onError: (String) -> Unit,
    ) {
        BiometricPromptHelper(activity).authenticate(
            title = title,
            subtitle = subtitle,
            negativeButtonText = negativeButtonText,
            requireStrong = false,
            onResult = { result ->
                when (result) {
                    BiometricAuthResult.Succeeded -> onSuccess()
                    BiometricAuthResult.Cancelled -> Unit
                    BiometricAuthResult.FailedAttempt -> onError("Biometric not recognized. Try again.")
                    is BiometricAuthResult.Lockout -> onError(result.message)
                    is BiometricAuthResult.Error -> onError(result.message)
                }
            },
        )
    }
}
