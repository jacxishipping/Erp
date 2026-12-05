package af.heratsalt.erp.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.LangCode
import af.heratsalt.erp.model.MineZone
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoMetaStyle
import java.util.Locale

private fun formatEditableNumber(value: Double): String {
    return if (value == value.toLong().toDouble()) {
        value.toLong().toString()
    } else {
        String.format(Locale.US, "%.2f", value).trimEnd('0').trimEnd('.')
    }
}

/**
 * Dialog component that pre-fills all details for a selected [MineZone] and submits updates
 * through the backend API via [onSave].
 */
@Composable
fun EditQuarryDialog(
    zone: MineZone,
    lang: LangCode,
    onDismiss: () -> Unit,
    onSave: (MineZone, (Result<MineZone>) -> Unit) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(lang)

    var region by remember(zone.id) { mutableStateOf(zone.region.ifBlank { "Ghoryan" }) }
    var zoneType by remember(zone.id) { mutableStateOf(zone.zoneType.ifBlank { "PIT" }) }
    var nameEn by remember(zone.id) { mutableStateOf(zone.nameEn) }
    var nameFa by remember(zone.id) { mutableStateOf(zone.nameFa) }
    var namePs by remember(zone.id) { mutableStateOf(zone.namePs) }
    var gpsCoords by remember(zone.id) { mutableStateOf(zone.gpsCoords) }
    var dailyTargetText by remember(zone.id) { mutableStateOf(formatEditableNumber(zone.dailyTargetMt)) }
    var reservesText by remember(zone.id) { mutableStateOf(formatEditableNumber(zone.estimatedReservesMt)) }
    var isActive by remember(zone.id) { mutableStateOf(zone.isActive) }
    var saving by remember(zone.id) { mutableStateOf(false) }
    var errorMessage by remember(zone.id) { mutableStateOf<String?>(null) }

    val dailyTargetValue = dailyTargetText.trim().toDoubleOrNull()
    val reservesValue = reservesText.trim().toDoubleOrNull()
    val isNameValid = nameEn.trim().isNotEmpty()
    val isTargetValid = dailyTargetValue != null && dailyTargetValue >= 0.0
    val isReservesValid = reservesValue != null && reservesValue >= 0.0
    val canSubmit = !saving && isNameValid && isTargetValid && isReservesValid

    val layoutDirection = if (lang.isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr

    Dialog(
        onDismissRequest = { if (!saving) onDismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        CompositionLocalProvider(LocalLayoutDirection provides layoutDirection) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 24.dp),
            shape = RoundedCornerShape(16.dp),
            color = c.bgCard,
            tonalElevation = 0.dp,
            border = androidx.compose.foundation.BorderStroke(1.dp, c.borderHover),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = s.editQuarryTitle,
                            style = MaterialTheme.typography.titleMedium,
                            color = c.textPrimary,
                        )
                        Spacer(Modifier.height(4.dp))
                        MineCodeTag(zone.code)
                    }
                    IconButton(
                        onClick = { if (!saving) onDismiss() },
                        enabled = !saving,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = s.close,
                            tint = c.textMuted,
                        )
                    }
                }

                HorizontalDivider(color = c.borderHair)

                Text(
                    text = "Region",
                    style = MaterialTheme.typography.labelMedium,
                    color = c.textSecondary,
                )
                MineSegmentedTabs(
                    items = listOf(
                        "Ghoryan" to "Ghoryan",
                        "Kuhsan" to "Kuhsan",
                    ),
                    selected = region,
                    onSelect = { region = it },
                )

                Text(
                    text = "Zone type",
                    style = MaterialTheme.typography.labelMedium,
                    color = c.textSecondary,
                )
                MineFilterRow(
                    items = listOf(
                        "PIT" to "Pit",
                        "TUNNEL" to "Tunnel",
                        "BRINE_PAN" to "Brine Pan",
                    ),
                    selected = zoneType,
                    onSelect = { zoneType = it },
                )

                MineTextField(
                    value = nameEn,
                    onValueChange = {
                        nameEn = it
                        errorMessage = null
                    },
                    label = "Name (English)",
                    placeholder = "e.g. Ghoryan Main Rock Salt Pit",
                    isError = !isNameValid,
                    supportingText = if (!isNameValid) "English name is required" else null,
                )

                MineTextField(
                    value = nameFa,
                    onValueChange = { nameFa = it },
                    label = "Name (Dari / دری)",
                    placeholder = "Optional — defaults to English",
                )

                MineTextField(
                    value = namePs,
                    onValueChange = { namePs = it },
                    label = "Name (Pashto / پښتو)",
                    placeholder = "Optional — defaults to English",
                )

                MineTextField(
                    value = gpsCoords,
                    onValueChange = { gpsCoords = it },
                    label = "GPS coordinates",
                    placeholder = "34.3421° N, 61.4912° E",
                    leadingIcon = Icons.Rounded.LocationOn,
                )

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    MineTextField(
                        value = dailyTargetText,
                        onValueChange = {
                            dailyTargetText = it
                            errorMessage = null
                        },
                        label = "Daily target (MT)",
                        keyboardType = KeyboardType.Decimal,
                        isError = !isTargetValid,
                        modifier = Modifier.weight(1f),
                    )
                    MineTextField(
                        value = reservesText,
                        onValueChange = {
                            reservesText = it
                            errorMessage = null
                        },
                        label = "Est. reserves (MT)",
                        keyboardType = KeyboardType.Decimal,
                        isError = !isReservesValid,
                        modifier = Modifier.weight(1f),
                    )
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(c.bgElevated)
                        .border(1.dp, c.borderHair, RoundedCornerShape(10.dp))
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = s.activeZoneToggleLabel,
                            style = MaterialTheme.typography.titleSmall,
                            color = c.textPrimary,
                        )
                        Text(
                            text = if (isActive) s.active else s.inactiveLabel,
                            style = MonoMetaStyle,
                            color = if (isActive) c.positive else c.textMuted,
                        )
                    }
                    Switch(
                        checked = isActive,
                        onCheckedChange = { isActive = it },
                        enabled = !saving,
                    )
                }

                if (!errorMessage.isNullOrBlank()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(c.negativeSubtle)
                            .border(1.dp, c.negative.copy(alpha = 0.35f), RoundedCornerShape(10.dp))
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.ErrorOutline,
                            contentDescription = null,
                            tint = c.negative,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = errorMessage!!,
                            style = MaterialTheme.typography.bodySmall,
                            color = c.negative,
                        )
                    }
                }

                Spacer(Modifier.height(4.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    MineSecondaryButton(
                        text = s.cancel,
                        onClick = onDismiss,
                        enabled = !saving,
                        modifier = Modifier.weight(1f),
                    )
                    MinePrimaryButton(
                        text = if (saving) s.syncing else s.save,
                        icon = if (saving) null else Icons.Rounded.Check,
                        enabled = canSubmit,
                        onClick = {
                            saving = true
                            errorMessage = null
                            val updated = zone.copy(
                                region = region,
                                zoneType = zoneType,
                                nameEn = nameEn.trim(),
                                nameFa = nameFa.trim().ifEmpty { nameEn.trim() },
                                namePs = namePs.trim().ifEmpty { nameEn.trim() },
                                gpsCoords = gpsCoords.trim(),
                                dailyTargetMt = dailyTargetValue ?: 0.0,
                                estimatedReservesMt = reservesValue ?: 0.0,
                                isActive = isActive,
                            )
                            onSave(updated) { result ->
                                saving = false
                                result.fold(
                                    onSuccess = { onDismiss() },
                                    onFailure = { err ->
                                        errorMessage = err.message ?: "Failed to update quarry zone"
                                    },
                                )
                            }
                        },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
        }
    }
}

/**
 * Confirmation dialog for safely deleting an active quarry zone via [QuarryRepository.DeleteQuarry].
 * If deletion is blocked because extraction logs exist, displays the reason and offers a
 * one-tap option to deactivate the zone instead.
 */
@Composable
fun DeleteQuarryConfirmationDialog(
    zone: MineZone,
    lang: LangCode,
    onDismiss: () -> Unit,
    onConfirmDelete: (MineZone, (Result<String>) -> Unit) -> Unit,
    onDeactivateInstead: (MineZone, (Result<MineZone>) -> Unit) -> Unit,
) {
    val c = LocalMineColors.current
    val s = Localization.strings(lang)
    var busy by remember(zone.id) { mutableStateOf(false) }
    var errorMessage by remember(zone.id) { mutableStateOf<String?>(null) }

    val showDeactivateFallback = !errorMessage.isNullOrBlank() && zone.isActive
    val layoutDirection = if (lang.isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr

    CompositionLocalProvider(LocalLayoutDirection provides layoutDirection) {
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        containerColor = c.bgCard,
        titleContentColor = c.textPrimary,
        textContentColor = c.textSecondary,
        icon = {
            Icon(
                imageVector = Icons.Rounded.DeleteOutline,
                contentDescription = null,
                tint = c.negative,
            )
        },
        title = {
            Text(
                text = s.deleteQuarryTitle,
                style = MaterialTheme.typography.titleMedium,
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    MineCodeTag(zone.code)
                    Text(
                        text = zone.localizedName(lang),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = c.textPrimary,
                    )
                }
                Text(
                    text = "${zone.region} · ${zone.zoneType}",
                    style = MonoMetaStyle,
                    color = c.textMuted,
                )
                Text(
                    text = s.deleteQuarryConfirmBody,
                    style = MaterialTheme.typography.bodySmall,
                    color = c.textSecondary,
                )
                if (!errorMessage.isNullOrBlank()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(c.negativeSubtle)
                            .border(1.dp, c.negative.copy(alpha = 0.35f), RoundedCornerShape(8.dp))
                            .padding(10.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.WarningAmber,
                            contentDescription = null,
                            tint = c.negative,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = errorMessage!!,
                            style = MaterialTheme.typography.bodySmall,
                            color = c.negative,
                        )
                    }
                }
                if (showDeactivateFallback) {
                    MineSecondaryButton(
                        text = s.deactivateInsteadAction,
                        icon = Icons.Rounded.VisibilityOff,
                        enabled = !busy,
                        onClick = {
                            busy = true
                            onDeactivateInstead(zone.copy(isActive = false)) { res ->
                                busy = false
                                res.fold(
                                    onSuccess = { onDismiss() },
                                    onFailure = { err ->
                                        errorMessage = err.message ?: "Failed to deactivate quarry zone"
                                    },
                                )
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        },
        confirmButton = {
            MineDangerButton(
                text = if (busy) s.syncing else s.deleteAction,
                icon = if (busy) null else Icons.Rounded.Delete,
                enabled = !busy,
                onClick = {
                    busy = true
                    errorMessage = null
                    onConfirmDelete(zone) { result ->
                        busy = false
                        result.fold(
                            onSuccess = { onDismiss() },
                            onFailure = { err ->
                                errorMessage = err.message ?: "Failed to delete quarry zone"
                            },
                        )
                    }
                },
            )
        },
        dismissButton = {
            MineSecondaryButton(
                text = s.cancel,
                enabled = !busy,
                onClick = onDismiss,
            )
        },
    )
    }
}
