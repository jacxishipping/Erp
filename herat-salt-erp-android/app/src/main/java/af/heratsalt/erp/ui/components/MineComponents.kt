package af.heratsalt.erp.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Inbox
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import af.heratsalt.erp.ui.theme.KpiValueStyle
import af.heratsalt.erp.ui.theme.LocalMineColors
import af.heratsalt.erp.ui.theme.MonoDataStyle
import af.heratsalt.erp.ui.theme.MonoMetaStyle

import androidx.compose.foundation.Image
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import af.heratsalt.erp.R

@Composable
fun BrandMonogram(sizeDp: Int = 34) {
    val c = LocalMineColors.current
    Box(
        modifier = Modifier
            .size(sizeDp.dp)
            .clip(CircleShape)
            .background(Color.White)
            .border(1.dp, c.accent.copy(alpha = 0.5f), CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Image(
            painter = painterResource(id = R.drawable.brand_logo),
            contentDescription = "Herat Salt Mine ERP",
            contentScale = ContentScale.Fit,
            modifier = Modifier.fillMaxSize(),
        )
    }
}

@Composable
fun MineCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    accentBorder: Boolean = false,
    containerColor: Color? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = LocalMineColors.current
    val shape = RoundedCornerShape(14.dp)
    val borderColor = if (accentBorder) c.accent.copy(alpha = 0.55f) else c.borderHair
    val bgColor = containerColor ?: c.bgCard
    val baseMod = modifier
        .fillMaxWidth()
        .clip(shape)
        .background(bgColor)
        .border(BorderStroke(1.dp, borderColor), shape)
        .let { if (onClick != null) it.clickable(onClick = onClick) else it }
        .padding(contentPadding)

    Column(modifier = baseMod, content = content)
}

@Composable
fun KpiCard(
    label: String,
    value: String,
    subtitle: String,
    accentValue: Boolean = true,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
) {
    val c = LocalMineColors.current
    MineCard(
        modifier = modifier,
        contentPadding = PaddingValues(14.dp),
        accentBorder = accentValue && !c.isDark,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = c.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            if (icon != null) {
                Spacer(Modifier.width(6.dp))
                Box(
                    modifier = Modifier
                        .size(26.dp)
                        .clip(RoundedCornerShape(7.dp))
                        .background(if (accentValue) c.accentSubtle else c.bgElevated),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = if (accentValue) c.accent else c.textSecondary,
                        modifier = Modifier.size(15.dp),
                    )
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = value,
            style = KpiValueStyle,
            color = if (accentValue) c.accent else c.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = subtitle,
            style = MonoMetaStyle,
            color = c.textMuted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/**
 * Compact 2- or 3-column summary strip for the top of ledger and field operational lists.
 */
@Composable
fun MineSummaryStrip(
    items: List<Pair<String, String>>,
    modifier: Modifier = Modifier,
) {
    val c = LocalMineColors.current
    val shape = RoundedCornerShape(12.dp)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(c.bgCard)
            .border(1.dp, c.borderHair, shape)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        items.forEachIndexed { index, (label, value) ->
            Column(
                modifier = Modifier.weight(1f),
                horizontalAlignment = if (index == 0) Alignment.Start else if (index == items.lastIndex) Alignment.End else Alignment.CenterHorizontally,
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    color = c.textMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = value,
                    style = MonoDataStyle.copy(fontWeight = FontWeight.SemiBold),
                    color = if (index == 0) c.accent else c.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (index < items.lastIndex) {
                Box(
                    modifier = Modifier
                        .padding(horizontal = 8.dp)
                        .width(1.dp)
                        .height(26.dp)
                        .background(c.borderHair),
                )
            }
        }
    }
}

/**
 * Non-interactive monospace code tag for ticket numbers, truck plates, SKUs, GL codes, and zone IDs.
 */
@Composable
fun MineCodeTag(
    text: String,
    modifier: Modifier = Modifier,
    accent: Boolean = true,
) {
    val c = LocalMineColors.current
    val shape = RoundedCornerShape(6.dp)
    Box(
        modifier = modifier
            .clip(shape)
            .background(if (accent) c.accentSubtle else c.bgElevated)
            .border(1.dp, if (accent) c.accent.copy(alpha = 0.25f) else c.borderHair, shape)
            .padding(horizontal = 7.dp, vertical = 3.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            style = MonoDataStyle.copy(fontSize = 12.sp, fontWeight = FontWeight.SemiBold),
            color = if (accent) c.accent else c.textPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
fun MinePrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: ImageVector? = null,
) {
    val c = LocalMineColors.current
    val haptic = LocalHapticFeedback.current
    Button(
        onClick = {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            onClick()
        },
        enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        shape = RoundedCornerShape(10.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = c.accent,
            contentColor = c.accentOn,
            disabledContainerColor = c.accent.copy(alpha = 0.30f),
            disabledContentColor = c.accentOn.copy(alpha = 0.55f),
        ),
        elevation = ButtonDefaults.buttonElevation(0.dp, 0.dp),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun MineSecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: ImageVector? = null,
) {
    val c = LocalMineColors.current
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(1.dp, c.borderHover),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = c.bgElevated,
            contentColor = c.textPrimary,
        ),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp), tint = c.textSecondary)
            Spacer(Modifier.width(6.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun MineDangerButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: ImageVector? = null,
) {
    val c = LocalMineColors.current
    val haptic = LocalHapticFeedback.current
    Button(
        onClick = {
            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
            onClick()
        },
        enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(1.dp, c.negative.copy(alpha = 0.25f)),
        colors = ButtonDefaults.buttonColors(
            containerColor = c.negativeSubtle,
            contentColor = c.negative,
            disabledContainerColor = c.negativeSubtle.copy(alpha = 0.4f),
            disabledContentColor = c.negative.copy(alpha = 0.45f),
        ),
        elevation = ButtonDefaults.buttonElevation(0.dp, 0.dp),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun MineTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    keyboardType: KeyboardType = KeyboardType.Text,
    isPassword: Boolean = false,
    singleLine: Boolean = true,
    isError: Boolean = false,
    supportingText: String? = null,
    leadingIcon: ImageVector? = null,
) {
    val c = LocalMineColors.current
    var passwordVisible by remember { mutableStateOf(false) }

    Column(modifier = modifier.fillMaxWidth()) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = if (isError) c.negative else c.textSecondary,
        )
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = if (placeholder.isNotEmpty()) {
                { Text(placeholder, color = c.textPlaceholder, style = MaterialTheme.typography.bodyMedium) }
            } else null,
            leadingIcon = if (leadingIcon != null) {
                { Icon(leadingIcon, contentDescription = null, tint = c.textMuted, modifier = Modifier.size(18.dp)) }
            } else null,
            trailingIcon = if (isPassword) {
                {
                    IconButton(onClick = { passwordVisible = !passwordVisible }) {
                        Icon(
                            imageVector = if (passwordVisible) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                            contentDescription = if (passwordVisible) "Hide password" else "Show password",
                            tint = c.textMuted,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            } else null,
            singleLine = singleLine,
            isError = isError,
            keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
            visualTransformation = if (isPassword && !passwordVisible) PasswordVisualTransformation() else VisualTransformation.None,
            shape = RoundedCornerShape(10.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = c.bgInput,
                unfocusedContainerColor = c.bgInput,
                errorContainerColor = c.bgInput,
                focusedBorderColor = c.accent,
                unfocusedBorderColor = c.borderHair,
                errorBorderColor = c.negative,
                focusedTextColor = c.textPrimary,
                unfocusedTextColor = c.textPrimary,
                cursorColor = c.accent,
            ),
            textStyle = if (keyboardType == KeyboardType.Number || keyboardType == KeyboardType.Decimal) {
                MonoDataStyle.copy(color = c.textPrimary, fontSize = 15.sp)
            } else {
                MaterialTheme.typography.bodyMedium.copy(color = c.textPrimary)
            },
            modifier = Modifier.fillMaxWidth(),
        )
        if (!supportingText.isNullOrBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(
                text = supportingText,
                style = MaterialTheme.typography.bodySmall,
                color = if (isError) c.negative else c.textMuted,
            )
        }
    }
}

@Composable
fun MineSearchBar(
    query: String,
    onQueryChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
) {
    val c = LocalMineColors.current
    OutlinedTextField(
        value = query,
        onValueChange = onQueryChange,
        placeholder = { Text(placeholder, color = c.textPlaceholder, style = MaterialTheme.typography.bodyMedium) },
        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = c.textMuted, modifier = Modifier.size(20.dp)) },
        trailingIcon = if (query.isNotEmpty()) {
            {
                IconButton(onClick = { onQueryChange("") }) {
                    Icon(Icons.Rounded.Close, contentDescription = "Clear", tint = c.textMuted, modifier = Modifier.size(18.dp))
                }
            }
        } else null,
        singleLine = true,
        shape = RoundedCornerShape(10.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = c.bgInput,
            unfocusedContainerColor = c.bgInput,
            focusedBorderColor = c.accent,
            unfocusedBorderColor = c.borderHair,
            focusedTextColor = c.textPrimary,
            unfocusedTextColor = c.textPrimary,
            cursorColor = c.accent,
        ),
        modifier = modifier.fillMaxWidth(),
    )
}

@Composable
fun <T> MineSegmentedTabs(
    items: List<Pair<T, String>>,
    selected: T,
    modifier: Modifier = Modifier,
    onSelect: (T) -> Unit,
) {
    val c = LocalMineColors.current
    val haptic = LocalHapticFeedback.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(11.dp))
            .background(c.bgElevated)
            .border(1.dp, c.borderHair, RoundedCornerShape(11.dp))
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        items.forEach { (value, label) ->
            val isSelected = value == selected
            val bgColor by animateColorAsState(
                targetValue = if (isSelected) c.bgCard else Color.Transparent,
                animationSpec = tween(180),
                label = "segBg",
            )
            val txtColor by animateColorAsState(
                targetValue = if (isSelected) c.accent else c.textSecondary,
                animationSpec = tween(180),
                label = "segTxt",
            )
            val shape = RoundedCornerShape(8.dp)
            Box(
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 40.dp)
                    .clip(shape)
                    .background(bgColor)
                    .let { if (isSelected) it.border(1.dp, c.borderHair, shape) else it }
                    .clickable {
                        if (!isSelected) {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelect(value)
                        }
                    }
                    .padding(horizontal = 8.dp, vertical = 8.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium,
                    color = txtColor,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
fun <T> MineFilterRow(
    items: List<Pair<T, String>>,
    selected: T,
    modifier: Modifier = Modifier,
    onSelect: (T) -> Unit,
) {
    val c = LocalMineColors.current
    val haptic = LocalHapticFeedback.current
    LazyRow(modifier = modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(items) { (value, label) ->
            val active = value == selected
            val shape = RoundedCornerShape(8.dp)
            Box(
                modifier = Modifier
                    .heightIn(min = 40.dp)
                    .clip(shape)
                    .background(if (active) c.accentSubtle else c.bgCard)
                    .border(
                        1.dp,
                        if (active) c.accent else c.borderHair,
                        shape,
                    )
                    .clickable {
                        if (!active) {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelect(value)
                        }
                    }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (active) c.accent else c.textSecondary,
                    maxLines = 1,
                )
            }
        }
    }
}

/**
 * Numbered step indicator for guided field wizards (1 -> 2 -> 3).
 * Completed steps are tappable for instant navigation back.
 */
@Composable
fun MineStepperHeader(
    steps: List<String>,
    currentStep: Int,
    onStepClick: ((Int) -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val c = LocalMineColors.current
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        steps.forEachIndexed { idx, label ->
            val stepNum = idx + 1
            val isCompleted = stepNum < currentStep
            val isActive = stepNum == currentStep
            val canTap = onStepClick != null && stepNum < currentStep

            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .let { if (canTap) it.clickable { onStepClick?.invoke(stepNum) } else it }
                    .padding(vertical = 4.dp, horizontal = 2.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(24.dp)
                        .clip(CircleShape)
                        .background(
                            when {
                                isActive -> c.accent
                                isCompleted -> c.positiveSubtle
                                else -> c.bgElevated
                            }
                        )
                        .border(
                            1.dp,
                            when {
                                isActive -> c.accent
                                isCompleted -> c.positive
                                else -> c.borderHair
                            },
                            CircleShape,
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    if (isCompleted) {
                        Icon(Icons.Rounded.Check, contentDescription = null, tint = c.positive, modifier = Modifier.size(14.dp))
                    } else {
                        Text(
                            text = "$stepNum",
                            style = MonoMetaStyle.copy(fontWeight = FontWeight.SemiBold),
                            color = if (isActive) c.accentOn else c.textMuted,
                        )
                    }
                }
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = if (isActive) FontWeight.SemiBold else FontWeight.Medium,
                    color = when {
                        isActive -> c.textPrimary
                        isCompleted -> c.positive
                        else -> c.textMuted
                    },
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            if (idx < steps.lastIndex) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .padding(horizontal = 6.dp)
                        .height(2.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(if (isCompleted) c.positive.copy(alpha = 0.6f) else c.borderHair),
                )
            }
        }
    }
}

enum class StatusTone { POSITIVE, WARNING, NEGATIVE, SKY, NEUTRAL }

@Composable
fun MineStatusBadge(text: String, tone: StatusTone) {
    val c = LocalMineColors.current
    val (bg, fg) = when (tone) {
        StatusTone.POSITIVE -> c.positiveSubtle to c.positive
        StatusTone.WARNING -> c.warningSubtle to c.warning
        StatusTone.NEGATIVE -> c.negativeSubtle to c.negative
        StatusTone.SKY -> c.skySubtle to c.sky
        StatusTone.NEUTRAL -> c.bgElevated to c.textSecondary
    }
    val shape = RoundedCornerShape(6.dp)
    Row(
        modifier = Modifier
            .clip(shape)
            .background(bg)
            .border(1.dp, fg.copy(alpha = if (tone == StatusTone.NEUTRAL) 0.14f else 0.24f), shape)
            .padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Box(
            modifier = Modifier
                .size(6.dp)
                .clip(CircleShape)
                .background(fg),
        )
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            color = fg,
            maxLines = 1,
        )
    }
}

@Composable
fun MineAlertBanner(
    message: String,
    tone: StatusTone = StatusTone.WARNING,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
) {
    val c = LocalMineColors.current
    val (bg, fg, defaultIcon) = when (tone) {
        StatusTone.POSITIVE -> Triple(c.positiveSubtle, c.positive, Icons.Rounded.Check)
        StatusTone.WARNING -> Triple(c.warningSubtle, c.warning, Icons.Rounded.WarningAmber)
        StatusTone.NEGATIVE -> Triple(c.negativeSubtle, c.negative, Icons.Rounded.ErrorOutline)
        StatusTone.SKY -> Triple(c.skySubtle, c.sky, Icons.Rounded.Info)
        StatusTone.NEUTRAL -> Triple(c.bgElevated, c.textSecondary, Icons.Rounded.Info)
    }
    val shape = RoundedCornerShape(10.dp)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(bg)
            .border(1.dp, fg.copy(alpha = 0.28f), shape)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(
            imageVector = icon ?: defaultIcon,
            contentDescription = null,
            tint = fg,
            modifier = Modifier.size(18.dp),
        )
        Text(
            text = message,
            style = MaterialTheme.typography.bodySmall,
            color = fg,
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
fun MineProgressBar(
    progress: Float,
    modifier: Modifier = Modifier,
    color: Color? = null,
) {
    val c = LocalMineColors.current
    val animatedProgress by animateFloatAsState(
        targetValue = progress.coerceIn(0f, 1f),
        animationSpec = tween(durationMillis = 420, easing = FastOutSlowInEasing),
        label = "progress",
    )
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(7.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(c.bgElevated),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth(animatedProgress)
                .fillMaxHeight()
                .clip(RoundedCornerShape(999.dp))
                .background(color ?: c.accent),
        )
    }
}

@Composable
fun MineSectionHeader(
    title: String,
    trailingText: String? = null,
    onTrailingClick: (() -> Unit)? = null,
) {
    val c = LocalMineColors.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = c.textPrimary,
            modifier = Modifier.weight(1f),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        if (trailingText != null) {
            Spacer(Modifier.width(8.dp))
            Text(
                text = trailingText,
                style = MaterialTheme.typography.labelMedium,
                color = if (onTrailingClick != null) c.accent else c.textMuted,
                modifier = if (onTrailingClick != null) {
                    Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable(onClick = onTrailingClick)
                        .padding(horizontal = 8.dp, vertical = 6.dp)
                } else Modifier,
            )
        }
    }
}

@Composable
fun ModuleDetailHeader(
    title: String,
    subtitle: String? = null,
    onBack: () -> Unit,
    actionIcon: ImageVector? = null,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    val c = LocalMineColors.current
    Column(modifier = Modifier.fillMaxWidth().background(c.bgSidebar)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(
                onClick = onBack,
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(c.bgElevated)
                    .border(1.dp, c.borderHair, RoundedCornerShape(10.dp)),
            ) {
                Icon(
                    Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Back",
                    tint = c.textPrimary,
                    modifier = Modifier.size(20.dp),
                )
            }
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    title,
                    style = MaterialTheme.typography.titleMedium,
                    color = c.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (!subtitle.isNullOrBlank()) {
                    Text(
                        subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = c.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            if (onAction != null && actionIcon != null) {
                Spacer(Modifier.width(8.dp))
                FilledTonalIconButton(
                    onClick = onAction,
                    shape = RoundedCornerShape(10.dp),
                    colors = IconButtonDefaults.filledTonalIconButtonColors(
                        containerColor = c.accent,
                        contentColor = c.accentOn,
                    ),
                    modifier = Modifier.size(44.dp),
                ) {
                    Icon(actionIcon, contentDescription = actionLabel ?: "Action")
                }
            }
        }
        HorizontalDivider(color = c.borderHair, thickness = 1.dp)
    }
}

@Composable
fun MineEmptyState(
    title: String,
    subtitle: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    icon: ImageVector = Icons.Rounded.Inbox,
) {
    val c = LocalMineColors.current
    MineCard(contentPadding = PaddingValues(26.dp)) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(c.bgElevated)
                    .border(1.dp, c.borderHair, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = c.textMuted, modifier = Modifier.size(24.dp))
            }
            Spacer(Modifier.height(12.dp))
            Text(
                title,
                style = MaterialTheme.typography.titleSmall,
                color = c.textPrimary,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = c.textSecondary,
                textAlign = TextAlign.Center,
            )
            if (actionLabel != null && onAction != null) {
                Spacer(Modifier.height(16.dp))
                MinePrimaryButton(text = actionLabel, onClick = onAction)
            }
        }
    }
}
