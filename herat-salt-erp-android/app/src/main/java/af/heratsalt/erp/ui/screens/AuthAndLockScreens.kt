package af.heratsalt.erp.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Backspace
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import af.heratsalt.erp.domain.SeedData
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.LangCode
import af.heratsalt.erp.model.OperatorSession
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoDataStyle
import af.heratsalt.erp.util.BiometricHelper
import af.heratsalt.erp.viewmodel.ErpUiState

@Composable
fun LoginScreen(
    state: ErpUiState,
    onServerLogin: (String, String, String) -> Unit,
    onOfflineOperatorSelect: (OperatorSession) -> Unit,
    onLanguageChange: (LangCode) -> Unit,
    onThemeToggle: () -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    var serverUrl by remember(state.serverUrl) { mutableStateOf(state.serverUrl) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bgMain)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        // Top header bar with Brand + Language/Theme quick switchers
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                BrandMonogram(sizeDp = 42)
                Column {
                    Text(s.brandName, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                    Text(s.brandSub, style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                }
            }
            IconButton(
                onClick = onThemeToggle,
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(c.bgCard)
                    .border(1.dp, c.borderHair, RoundedCornerShape(10.dp)),
            ) {
                Icon(
                    if (state.darkTheme) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                    contentDescription = s.themeLabel,
                    tint = c.textSecondary,
                )
            }
        }

        // Language picker bar (EN / Dari / Pashto)
        MineSegmentedTabs(
            items = listOf(
                LangCode.EN to "English",
                LangCode.FA to "دری",
                LangCode.PS to "پښتو",
            ),
            selected = state.lang,
            onSelect = onLanguageChange,
        )

        // Online Server JWT Sign In Card
        MineCard {
            Text(s.signInTitle, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
            Spacer(Modifier.height(4.dp))
            Text(
                "Connect to your live Herat Salt ERP server for real-time PostgreSQL sync.",
                style = MaterialTheme.typography.bodySmall,
                color = c.textSecondary,
            )
            Spacer(Modifier.height(14.dp))

            MineTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it },
                label = s.serverUrlLabel,
                placeholder = "https://erp.heratsalt.af",
                keyboardType = KeyboardType.Uri,
            )
            Spacer(Modifier.height(10.dp))
            MineTextField(
                value = email,
                onValueChange = { email = it },
                label = s.emailLabel,
                placeholder = "owner@heratsalt.af",
                keyboardType = KeyboardType.Email,
            )
            Spacer(Modifier.height(10.dp))
            MineTextField(
                value = password,
                onValueChange = { password = it },
                label = s.passwordLabel,
                placeholder = "••••••••",
                isPassword = true,
            )

            if (!state.authError.isNullOrBlank()) {
                Spacer(Modifier.height(10.dp))
                Text(
                    text = state.authError,
                    style = MaterialTheme.typography.bodySmall,
                    color = c.negative,
                )
            }

            Spacer(Modifier.height(16.dp))
            MinePrimaryButton(
                text = if (state.authBusy) s.syncing else s.signInServer,
                onClick = { onServerLogin(serverUrl, email, password) },
                enabled = !state.authBusy && email.isNotBlank() && password.isNotBlank(),
                icon = Icons.Rounded.LockOpen,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        // Instant Offline Field Operator Selector (zero friction at remote mine sites)
        MineSectionHeader(
            title = s.quickOfflineFieldLogin,
            trailingText = "6 RBAC Roles",
        )

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SeedData.demoOperators.forEach { op ->
                MineCard(
                    onClick = { onOfflineOperatorSelect(op) },
                    contentPadding = PaddingValues(14.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(op.fullName, style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                            Spacer(Modifier.height(2.dp))
                            Text(
                                "${Localization.roleLabel(op.role, state.lang)} · ${op.email}",
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textSecondary,
                            )
                        }
                        Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = c.accent)
                    }
                }
            }
        }
    }
}

@Composable
fun PinBiometricLockScreen(
    state: ErpUiState,
    onVerifyPin: (String) -> Boolean,
    onBiometricSuccess: () -> Unit,
    onSignOut: () -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val context = LocalContext.current
    val activity = context as? FragmentActivity
    var pinInput by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val canUseBio = remember(context) { BiometricHelper.canAuthenticate(context) }

    fun triggerBiometric() {
        if (activity != null && canUseBio) {
            BiometricHelper.promptBiometric(
                activity = activity,
                title = s.brandName,
                subtitle = state.session?.fullName ?: s.unlockWithBiometrics,
                negativeButtonText = s.cancel,
                onSuccess = onBiometricSuccess,
                onError = { msg -> errorMsg = msg },
            )
        }
    }

    LaunchedEffect(state.biometricEnabled, canUseBio) {
        if (state.biometricEnabled && canUseBio) {
            triggerBiometric()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(c.bgMain)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        // Top operator identity
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Spacer(Modifier.height(20.dp))
            BrandMonogram(sizeDp = 52)
            Spacer(Modifier.height(14.dp))
            Text(state.session?.fullName ?: s.brandName, style = MaterialTheme.typography.headlineSmall, color = c.textPrimary)
            Spacer(Modifier.height(4.dp))
            Text(
                state.session?.let { Localization.roleLabel(it.role, state.lang) } ?: "",
                style = MaterialTheme.typography.bodySmall,
                color = c.textSecondary,
            )
        }

        // PIN Dots + Numeric Keypad
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(s.enterPinTitle, style = MaterialTheme.typography.titleSmall, color = c.textSecondary)
            Spacer(Modifier.height(18.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                repeat(4) { idx ->
                    val filled = idx < pinInput.length
                    Box(
                        modifier = Modifier
                            .size(16.dp)
                            .clip(CircleShape)
                            .background(if (filled) c.accent else c.bgElevated)
                            .border(1.dp, if (filled) c.accent else c.borderHover, CircleShape),
                    )
                }
            }

            Spacer(Modifier.height(12.dp))
            Text(
                text = errorMsg ?: " ",
                style = MaterialTheme.typography.bodySmall,
                color = c.negative,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(18.dp))

            if (state.hasPinConfigured) {
                val rows = listOf(
                    listOf("1", "2", "3"),
                    listOf("4", "5", "6"),
                    listOf("7", "8", "9"),
                )
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    rows.forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            row.forEach { digit ->
                                PinKeyButton(label = digit) {
                                    if (pinInput.length < 4) {
                                        errorMsg = null
                                        val next = pinInput + digit
                                        pinInput = next
                                        if (next.length == 4) {
                                            if (!onVerifyPin(next)) {
                                                errorMsg = s.wrongPinError
                                                pinInput = ""
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (state.biometricEnabled && canUseBio) {
                            Box(
                                modifier = Modifier
                                    .size(72.dp)
                                    .clip(CircleShape)
                                    .background(c.accentSubtle)
                                    .clickable { triggerBiometric() },
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(Icons.Rounded.Fingerprint, contentDescription = s.unlockWithBiometrics, tint = c.accent, modifier = Modifier.size(30.dp))
                            }
                        } else {
                            Spacer(Modifier.size(72.dp))
                        }

                        PinKeyButton(label = "0") {
                            if (pinInput.length < 4) {
                                errorMsg = null
                                val next = pinInput + "0"
                                pinInput = next
                                if (next.length == 4 && !onVerifyPin(next)) {
                                    errorMsg = s.wrongPinError
                                    pinInput = ""
                                }
                            }
                        }

                        Box(
                            modifier = Modifier
                                .size(72.dp)
                                .clip(CircleShape)
                                .background(c.bgCard)
                                .border(1.dp, c.borderHair, CircleShape)
                                .clickable {
                                    if (pinInput.isNotEmpty()) pinInput = pinInput.dropLast(1)
                                },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(Icons.AutoMirrored.Rounded.Backspace, contentDescription = "Delete", tint = c.textSecondary)
                        }
                    }
                }
            } else if (state.biometricEnabled && canUseBio) {
                MinePrimaryButton(
                    text = s.unlockWithBiometrics,
                    onClick = { triggerBiometric() },
                    icon = Icons.Rounded.Fingerprint,
                )
            }
        }

        TextButton(onClick = onSignOut) {
            Text(s.signOut, color = c.textSecondary)
        }
    }
}

@Composable
private fun PinKeyButton(label: String, onClick: () -> Unit) {
    val c = LocalMineColors.current
    Box(
        modifier = Modifier
            .size(72.dp)
            .clip(CircleShape)
            .background(c.bgCard)
            .border(BorderStroke(1.dp, c.borderHair), CircleShape)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = MonoDataStyle.copy(fontSize = 24.sp, fontWeight = FontWeight.SemiBold),
            color = c.textPrimary,
        )
    }
}
