package af.heratsalt.erp.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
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
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import af.heratsalt.erp.domain.SeedData
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.LangCode
import af.heratsalt.erp.model.OperatorSession
import af.heratsalt.erp.model.UserRole
import af.heratsalt.erp.ui.components.*
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoDataStyle
import af.heratsalt.erp.util.BiometricAuthResult
import af.heratsalt.erp.util.BiometricPromptHelper
import af.heratsalt.erp.util.BiometricStatus
import af.heratsalt.erp.viewmodel.ErpUiState
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private fun roleIcon(role: UserRole): ImageVector = when (role) {
    UserRole.MINE_OWNER -> Icons.Rounded.WorkspacePremium
    UserRole.SITE_OPS_MANAGER -> Icons.Rounded.Engineering
    UserRole.WEIGHBRIDGE_CLERK -> Icons.Rounded.Scale
    UserRole.WAREHOUSE_OFFICER -> Icons.Rounded.Warehouse
    UserRole.FINANCE_OFFICER -> Icons.Rounded.AccountBalance
    UserRole.HSE_COMPLIANCE_OFFICER -> Icons.Rounded.HealthAndSafety
}

@Composable
fun LoginScreen(
    state: ErpUiState,
    onServerLogin: (String, String, String) -> Unit,
    onOfflineOperatorSelect: (OperatorSession) -> Unit,
    onBiometricVerified: () -> Unit = {},
    onLanguageChange: (LangCode) -> Unit,
    onThemeToggle: () -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(state.lang)
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val activity = context as? FragmentActivity
    val biometricHelper = remember(activity) { activity?.let { BiometricPromptHelper(it) } }
    val biometricStatus = remember(context) {
        BiometricPromptHelper.checkAvailability(context, requireStrong = false)
    }
    val canUseBiometric = biometricStatus == BiometricStatus.AVAILABLE && biometricHelper != null

    var serverUrl by remember(state.serverUrl) { mutableStateOf(state.serverUrl) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var requireBiometricGuard by remember(canUseBiometric) { mutableStateOf(canUseBiometric) }
    var biometricError by remember { mutableStateOf<String?>(null) }

    DisposableEffect(biometricHelper) {
        onDispose {
            biometricHelper?.cancelAuthentication()
        }
    }

    fun runGuardedLogin(subtitle: String, onApproved: () -> Unit) {
        biometricError = null
        if (!requireBiometricGuard || !canUseBiometric || biometricHelper == null) {
            onApproved()
            return
        }
        biometricHelper.authenticate(
            title = s.brandName,
            subtitle = subtitle,
            description = when (state.lang) {
                LangCode.FA -> "برای تکمیل ورود اولیه به سیستم، هویت خود را با اثر انگشت یا چهره تأیید کنید."
                LangCode.PS -> "سیستم ته د لومړي ننوتلو بشپړولو لپاره خپله پېژندنه د ګوتې نښې یا مخ له لارې تایید کړئ."
                LangCode.EN -> "Verify your identity with biometrics to complete initial sign-in."
            },
            negativeButtonText = s.cancel,
            requireStrong = false,
            confirmationRequired = true,
            onResult = { result ->
                when (result) {
                    BiometricAuthResult.Succeeded -> {
                        biometricError = null
                        onBiometricVerified()
                        onApproved()
                    }
                    BiometricAuthResult.FailedAttempt -> {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        biometricError = when (state.lang) {
                            LangCode.FA -> "اثر انگشت یا چهره شناسایی نشد. دوباره تلاش کنید."
                            LangCode.PS -> "د ګوتې نښه یا مخ ونه پېژندل شو. بیا هڅه وکړئ."
                            LangCode.EN -> "Biometric not recognized. Please try again."
                        }
                    }
                    BiometricAuthResult.Cancelled -> {
                        biometricError = when (state.lang) {
                            LangCode.FA -> "تأیید بیومتریک لغو شد. ورود انجام نشد."
                            LangCode.PS -> "بایومتریک تایید لغوه شو. ننوتل بشپړ نه شول."
                            LangCode.EN -> "Biometric verification cancelled. Sign-in was not completed."
                        }
                    }
                    is BiometricAuthResult.Lockout -> {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        biometricError = result.message
                    }
                    is BiometricAuthResult.Error -> {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        biometricError = result.message
                    }
                }
            },
        )
    }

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
        // Top header bar with Brand + Theme quick switcher
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.weight(1f),
            ) {
                BrandMonogram(sizeDp = 44)
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        s.brandName,
                        style = MaterialTheme.typography.titleMedium,
                        color = c.textPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        s.brandSub,
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            Spacer(Modifier.width(8.dp))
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
                    tint = c.accent,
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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(s.signInTitle, style = MaterialTheme.typography.titleMedium, color = c.textPrimary)
                MineStatusBadge("JWT Sync", StatusTone.SKY)
            }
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
                placeholder = "https://erp-eggl.vercel.app",
                keyboardType = KeyboardType.Uri,
                leadingIcon = Icons.Rounded.Dns,
            )
            Spacer(Modifier.height(10.dp))
            MineTextField(
                value = email,
                onValueChange = { email = it },
                label = s.emailLabel,
                placeholder = "owner@heratsalt.af",
                keyboardType = KeyboardType.Email,
                leadingIcon = Icons.Rounded.Email,
            )
            Spacer(Modifier.height(10.dp))
            MineTextField(
                value = password,
                onValueChange = { password = it },
                label = s.passwordLabel,
                placeholder = "••••••••",
                isPassword = true,
                leadingIcon = Icons.Rounded.Key,
            )

            Spacer(Modifier.height(12.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (canUseBiometric && requireBiometricGuard) c.positiveSubtle else c.bgElevated)
                    .border(
                        1.dp,
                        if (canUseBiometric && requireBiometricGuard) c.positive.copy(alpha = 0.3f) else c.borderHair,
                        RoundedCornerShape(10.dp),
                    )
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.Fingerprint,
                    contentDescription = null,
                    tint = if (canUseBiometric && requireBiometricGuard) c.positive else c.textMuted,
                    modifier = Modifier.size(22.dp),
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = when (state.lang) {
                            LangCode.FA -> "تأیید بیومتریک هنگام ورود"
                            LangCode.PS -> "د ننوتلو پر مهال بایومتریک تایید"
                            LangCode.EN -> "Biometric Login Verification"
                        },
                        style = MaterialTheme.typography.labelLarge,
                        color = c.textPrimary,
                    )
                    Text(
                        text = if (canUseBiometric) {
                            when (state.lang) {
                                LangCode.FA -> "پیش از صدور نشست، اثر انگشت یا چهره بررسی می‌شود"
                                LangCode.PS -> "د ناستې له پیل مخکې د ګوتې نښه یا مخ تاییدېږي"
                                LangCode.EN -> "Requires fingerprint or face check before sign-in"
                            }
                        } else {
                            BiometricPromptHelper.unavailabilityMessage(biometricStatus)
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary,
                    )
                }
                Switch(
                    checked = canUseBiometric && requireBiometricGuard,
                    enabled = canUseBiometric,
                    onCheckedChange = { enabled ->
                        biometricError = null
                        requireBiometricGuard = enabled
                    },
                )
            }

            val combinedAuthError = biometricError ?: state.authError
            if (!combinedAuthError.isNullOrBlank()) {
                Spacer(Modifier.height(12.dp))
                MineAlertBanner(message = combinedAuthError, tone = StatusTone.NEGATIVE)
            }

            Spacer(Modifier.height(16.dp))
            MinePrimaryButton(
                text = if (state.authBusy) s.syncing else s.signInServer,
                onClick = {
                    runGuardedLogin(
                        subtitle = email.trim().ifBlank { s.signInTitle },
                        onApproved = { onServerLogin(serverUrl, email, password) },
                    )
                },
                enabled = !state.authBusy && email.isNotBlank() && password.isNotBlank(),
                icon = if (canUseBiometric && requireBiometricGuard) Icons.Rounded.Fingerprint else Icons.Rounded.LockOpen,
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
                    onClick = {
                        runGuardedLogin(
                            subtitle = op.fullName,
                            onApproved = { onOfflineOperatorSelect(op) },
                        )
                    },
                    contentPadding = PaddingValues(14.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(c.accentSubtle)
                                .border(1.dp, c.accent.copy(alpha = 0.25f), RoundedCornerShape(10.dp)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = roleIcon(op.role),
                                contentDescription = null,
                                tint = c.accent,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                op.fullName,
                                style = MaterialTheme.typography.titleSmall,
                                color = c.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Spacer(Modifier.height(2.dp))
                            Text(
                                "${Localization.roleLabel(op.role, state.lang)} · ${op.email}",
                                style = MaterialTheme.typography.bodySmall,
                                color = c.textSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Icon(
                            Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                            contentDescription = null,
                            tint = c.accent,
                        )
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
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val activity = context as? FragmentActivity
    var pinInput by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    val shakeOffset = remember { Animatable(0f) }

    val biometricHelper = remember(activity) { activity?.let { BiometricPromptHelper(it) } }
    val canUseBio = remember(context) {
        BiometricPromptHelper.checkAvailability(context, requireStrong = false) == BiometricStatus.AVAILABLE
    }

    DisposableEffect(biometricHelper) {
        onDispose {
            biometricHelper?.cancelAuthentication()
        }
    }

    fun triggerErrorShake() {
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
        scope.launch {
            shakeOffset.snapTo(0f)
            listOf(-18f, 18f, -12f, 12f, -6f, 0f).forEach { target ->
                shakeOffset.animateTo(target, animationSpec = tween(42))
            }
        }
    }

    fun handleDigit(digit: String) {
        if (pinInput.length < 4) {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            errorMsg = null
            val next = pinInput + digit
            pinInput = next
            if (next.length == 4) {
                if (!onVerifyPin(next)) {
                    errorMsg = s.wrongPinError
                    pinInput = ""
                    triggerErrorShake()
                }
            }
        }
    }

    fun triggerBiometric() {
        if (biometricHelper != null && canUseBio) {
            biometricHelper.authenticate(
                title = s.brandName,
                subtitle = state.session?.fullName ?: s.unlockWithBiometrics,
                negativeButtonText = s.cancel,
                requireStrong = false,
                onResult = { result ->
                    when (result) {
                        BiometricAuthResult.Succeeded -> {
                            errorMsg = null
                            onBiometricSuccess()
                        }
                        BiometricAuthResult.Cancelled -> Unit
                        BiometricAuthResult.FailedAttempt -> {
                            errorMsg = when (state.lang) {
                                LangCode.FA -> "اثر انگشت یا چهره شناسایی نشد."
                                LangCode.PS -> "د ګوتې نښه یا مخ ونه پېژندل شو."
                                LangCode.EN -> "Biometric not recognized. Try again."
                            }
                            triggerErrorShake()
                        }
                        is BiometricAuthResult.Lockout -> {
                            errorMsg = result.message
                            triggerErrorShake()
                        }
                        is BiometricAuthResult.Error -> {
                            errorMsg = result.message
                            triggerErrorShake()
                        }
                    }
                },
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
            Spacer(Modifier.height(16.dp))
            BrandMonogram(sizeDp = 54)
            Spacer(Modifier.height(14.dp))
            Text(
                state.session?.fullName ?: s.brandName,
                style = MaterialTheme.typography.headlineSmall,
                color = c.textPrimary,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(6.dp))
            state.session?.let {
                MineStatusBadge(Localization.roleLabel(it.role, state.lang), StatusTone.NEUTRAL)
            }
        }

        // PIN Dots + Numeric Keypad
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(s.enterPinTitle, style = MaterialTheme.typography.titleSmall, color = c.textSecondary)
            Spacer(Modifier.height(20.dp))

            Row(
                horizontalArrangement = Arrangement.spacedBy(18.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .height(24.dp)
                    .offset { IntOffset(shakeOffset.value.roundToInt(), 0) },
            ) {
                repeat(4) { idx ->
                    val filled = idx < pinInput.length
                    val dotSize by animateDpAsState(if (filled) 17.dp else 13.dp, tween(130), label = "dotSize")
                    val dotColor by animateColorAsState(
                        if (errorMsg != null) c.negative else if (filled) c.accent else c.bgElevated,
                        tween(140),
                        label = "dotColor",
                    )
                    val borderColor by animateColorAsState(
                        if (errorMsg != null) c.negative else if (filled) c.accent else c.borderHover,
                        tween(140),
                        label = "dotBorder",
                    )
                    Box(
                        modifier = Modifier
                            .size(dotSize)
                            .clip(CircleShape)
                            .background(dotColor)
                            .border(1.5.dp, borderColor, CircleShape),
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
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    rows.forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                            row.forEach { digit ->
                                PinKeyButton(label = digit) { handleDigit(digit) }
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(18.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (state.biometricEnabled && canUseBio) {
                            Box(
                                modifier = Modifier
                                    .size(72.dp)
                                    .clip(CircleShape)
                                    .background(c.accentSubtle)
                                    .border(1.dp, c.accent.copy(alpha = 0.3f), CircleShape)
                                    .clickable { triggerBiometric() },
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(Icons.Rounded.Fingerprint, contentDescription = s.unlockWithBiometrics, tint = c.accent, modifier = Modifier.size(30.dp))
                            }
                        } else {
                            Spacer(Modifier.size(72.dp))
                        }

                        PinKeyButton(label = "0") { handleDigit("0") }

                        Box(
                            modifier = Modifier
                                .size(72.dp)
                                .clip(CircleShape)
                                .background(c.bgCard)
                                .border(1.dp, c.borderHair, CircleShape)
                                .clickable {
                                    if (pinInput.isNotEmpty()) {
                                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                        pinInput = pinInput.dropLast(1)
                                    }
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
            Text(s.signOut, color = c.textSecondary, style = MaterialTheme.typography.labelLarge)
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
            .border(BorderStroke(1.dp, c.borderHover), CircleShape)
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
