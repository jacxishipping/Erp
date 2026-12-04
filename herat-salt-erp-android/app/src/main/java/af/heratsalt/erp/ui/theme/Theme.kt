package af.heratsalt.erp.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import af.heratsalt.erp.model.LangCode

/**
 * Exact "The Mine Office" design system tokens mirrored from herat-salt-erp/DESIGN.md.
 * Warm mineral-earth dark palette (#0C0A08 + Salt Crystal Brass #D4B35A)
 * and Warm Paper light palette (#F6F3ED + Deep Brass #B8942E).
 */
@Immutable
data class MineOfficeColors(
    val isDark: Boolean,
    val bgMain: Color,
    val bgSidebar: Color,
    val bgCard: Color,
    val bgElevated: Color,
    val bgInput: Color,
    val bgTerminal: Color,
    val borderHair: Color,
    val borderHover: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val textPlaceholder: Color,
    val accent: Color,
    val accentHover: Color,
    val accentOn: Color,
    val accentSubtle: Color,
    val navActiveBg: Color,
    val navActiveText: Color,
    val positive: Color,
    val positiveSubtle: Color,
    val warning: Color,
    val warningSubtle: Color,
    val negative: Color,
    val negativeSubtle: Color,
    val sky: Color,
    val skySubtle: Color,
)

val DarkMineColors = MineOfficeColors(
    isDark = true,
    bgMain = Color(0xFF0C0A08),
    bgSidebar = Color(0xFF0E0C0A),
    bgCard = Color(0xFF121110),
    bgElevated = Color(0xFF1A1714),
    bgInput = Color(0xFF0A0907),
    bgTerminal = Color(0xFF060504),
    borderHair = Color(0x12FFFFFF),
    borderHover = Color(0x21FFFFFF),
    textPrimary = Color(0xFFEDECE8),
    textSecondary = Color(0xFF8C8880),
    textMuted = Color(0xFF5E5A54),
    textPlaceholder = Color(0xFF413D38),
    accent = Color(0xFFD4B35A),
    accentHover = Color(0xFFE0C26E),
    accentOn = Color(0xFF1A1714),
    accentSubtle = Color(0x1FD4B35A),
    navActiveBg = Color(0x1AD4B35A),
    navActiveText = Color(0xFFEDECE8),
    positive = Color(0xFF22C55E),
    positiveSubtle = Color(0x1A22C55E),
    warning = Color(0xFFF59E0B),
    warningSubtle = Color(0x1AF59E0B),
    negative = Color(0xFFF43F5E),
    negativeSubtle = Color(0x1AF43F5E),
    sky = Color(0xFF38BDF8),
    skySubtle = Color(0x1A38BDF8),
)

val LightMineColors = MineOfficeColors(
    isDark = false,
    bgMain = Color(0xFFF6F3ED),
    bgSidebar = Color(0xFFFFFFFF),
    bgCard = Color(0xFFFFFFFF),
    bgElevated = Color(0xFFEDE9E2),
    bgInput = Color(0xFFF9F7F3),
    bgTerminal = Color(0xFFF0ECE4),
    borderHair = Color(0x120F172A),
    borderHover = Color(0x240F172A),
    textPrimary = Color(0xFF1C1914),
    textSecondary = Color(0xFF4D4841),
    textMuted = Color(0xFF7C7770),
    textPlaceholder = Color(0xFFA09A92),
    accent = Color(0xFFB8942E),
    accentHover = Color(0xFFCCA63A),
    accentOn = Color(0xFFFFFFFF),
    accentSubtle = Color(0x14B8942E),
    navActiveBg = Color(0x14B8942E),
    navActiveText = Color(0xFF8A6F1C),
    positive = Color(0xFF16A34A),
    positiveSubtle = Color(0x1716A34A),
    warning = Color(0xFFD97706),
    warningSubtle = Color(0x17D97706),
    negative = Color(0xFFE11D48),
    negativeSubtle = Color(0x17E11D48),
    sky = Color(0xFF0284C7),
    skySubtle = Color(0x170284C7),
)

val LocalMineColors = staticCompositionLocalOf { DarkMineColors }

@Composable
fun HeratSaltErpTheme(
    darkTheme: Boolean = true,
    langCode: LangCode = LangCode.EN,
    content: @Composable () -> Unit,
) {
    val mineColors = if (darkTheme) DarkMineColors else LightMineColors
    val layoutDirection = if (langCode.isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr

    val materialScheme = if (darkTheme) {
        darkColorScheme(
            primary = mineColors.accent,
            onPrimary = mineColors.accentOn,
            secondary = mineColors.textSecondary,
            onSecondary = mineColors.bgMain,
            background = mineColors.bgMain,
            onBackground = mineColors.textPrimary,
            surface = mineColors.bgCard,
            onSurface = mineColors.textPrimary,
            surfaceVariant = mineColors.bgElevated,
            onSurfaceVariant = mineColors.textSecondary,
            outline = mineColors.borderHair,
            error = mineColors.negative,
            onError = Color.White,
        )
    } else {
        lightColorScheme(
            primary = mineColors.accent,
            onPrimary = mineColors.accentOn,
            secondary = mineColors.textSecondary,
            onSecondary = mineColors.bgCard,
            background = mineColors.bgMain,
            onBackground = mineColors.textPrimary,
            surface = mineColors.bgCard,
            onSurface = mineColors.textPrimary,
            surfaceVariant = mineColors.bgElevated,
            onSurfaceVariant = mineColors.textSecondary,
            outline = mineColors.borderHair,
            error = mineColors.negative,
            onError = Color.White,
        )
    }

    CompositionLocalProvider(
        LocalMineColors provides mineColors,
        LocalLayoutDirection provides layoutDirection,
    ) {
        MaterialTheme(
            colorScheme = materialScheme,
            typography = MineTypography,
            content = content,
        )
    }
}
