package af.heratsalt.erp

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.fragment.app.FragmentActivity
import af.heratsalt.erp.ui.ErpAppRoot
import af.heratsalt.erp.viewmodel.ErpViewModel

/**
 * FragmentActivity host enabling Android BiometricPrompt alongside Jetpack Compose edge-to-edge UI.
 */
class MainActivity : FragmentActivity() {
    private val erpViewModel: ErpViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            ErpAppRoot(viewModel = erpViewModel)
        }
    }
}
