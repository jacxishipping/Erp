package af.heratsalt.erp

import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import af.heratsalt.erp.util.BiometricAuthResult
import af.heratsalt.erp.util.BiometricPromptHelper
import af.heratsalt.erp.util.BiometricStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BiometricPromptHelperTest {

    @Test
    fun mapsBiometricManagerStatusCodesAccurately() {
        assertEquals(
            BiometricStatus.AVAILABLE,
            BiometricPromptHelper.mapStatusCode(BiometricManager.BIOMETRIC_SUCCESS),
        )
        assertEquals(
            BiometricStatus.NONE_ENROLLED,
            BiometricPromptHelper.mapStatusCode(BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED),
        )
        assertEquals(
            BiometricStatus.NO_HARDWARE,
            BiometricPromptHelper.mapStatusCode(BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE),
        )
        assertEquals(
            BiometricStatus.HARDWARE_UNAVAILABLE,
            BiometricPromptHelper.mapStatusCode(BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE),
        )
        assertEquals(
            BiometricStatus.SECURITY_UPDATE_REQUIRED,
            BiometricPromptHelper.mapStatusCode(BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED),
        )
        assertEquals(
            BiometricStatus.UNSUPPORTED,
            BiometricPromptHelper.mapStatusCode(BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED),
        )
    }

    @Test
    fun mapsCancellationLockoutAndErrorsFailClosed() {
        assertEquals(
            BiometricAuthResult.Cancelled,
            BiometricPromptHelper.mapErrorCode(BiometricPrompt.ERROR_USER_CANCELED, "Cancelled"),
        )
        assertEquals(
            BiometricAuthResult.Cancelled,
            BiometricPromptHelper.mapErrorCode(BiometricPrompt.ERROR_NEGATIVE_BUTTON, "Cancel"),
        )
        assertEquals(
            BiometricAuthResult.Cancelled,
            BiometricPromptHelper.mapErrorCode(BiometricPrompt.ERROR_CANCELED, ""),
        )

        val tempLock = BiometricPromptHelper.mapErrorCode(BiometricPrompt.ERROR_LOCKOUT, "")
        assertTrue(tempLock is BiometricAuthResult.Lockout)
        assertFalse((tempLock as BiometricAuthResult.Lockout).permanent)

        val permLock = BiometricPromptHelper.mapErrorCode(BiometricPrompt.ERROR_LOCKOUT_PERMANENT, "")
        assertTrue(permLock is BiometricAuthResult.Lockout)
        assertTrue((permLock as BiometricAuthResult.Lockout).permanent)

        val genericErr = BiometricPromptHelper.mapErrorCode(BiometricPrompt.ERROR_HW_UNAVAILABLE, "Sensor busy")
        assertTrue(genericErr is BiometricAuthResult.Error)
        assertEquals("Sensor busy", (genericErr as BiometricAuthResult.Error).message)
    }
}
