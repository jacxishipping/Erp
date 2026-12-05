package af.heratsalt.erp.ui.theme

import android.app.Activity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.LayoutDirection
import androidx.core.view.WindowCompat
import af.heratsalt.erp.model.LangCode

/**
 * Exact "The Mine Office" design system tokens mirrored from herat-salt-erp/DESIGN.md.
 * Warm mineral-earth dark palette (#0C0A08 + Salt Crystal Brass #D4B35A)
 * and WCAG AA+ Warm Paper light palette (#F6F3ED + Deep Brass #B48E28).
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
    borderHair = Color(0x14FFFFFF),
    borderHover = Color(0x26FFFFFF),
    textPrimary = Color(0xFFEDECE8),
    textSecondary = Color(0xFF9C978E),
    textMuted = Color(0xFF6B665F),
    textPlaceholder = Color(0xFF4A4640),
    accent = Color(0xFFD4B35A),
    accentHover = Color(0xFFE0C26E),
    accentOn = Color(0xFF1A1714),
    accentSubtle = Color(0x21D4B35A),
    navActiveBg = Color(0x1FD4B35A),
    navActiveText = Color(0xFFEDECE8),
    positive = Color(0xFF22C55E),
    positiveSubtle = Color(0x1C22C55E),
    warning = Color(0xFFF59E0B),
    warningSubtle = Color(0x1CF59E0B),
    negative = Color(0xFFF43F5E),
    negativeSubtle = Color(0x1CF43F5E),
    sky = Color(0xFF38BDF8),
    skySubtle = Color(0x1C38BDF8),
)

val LightMineColors = MineOfficeColors(
    isDark = false,
    bgMain = Color(0xFFF6F3ED),
    bgSidebar = Color(0xFFFFFFFF),
    bgCard = Color(0xFFFFFFFF),
    bgElevated = Color(0xFFEDE9E2),
    bgInput = Color(0xFFF9F7F3),
    bgTerminal = Color(0xFFF0ECE4),
    borderHair = Color(0x171C1914),
    borderHover = Color(0x2B1C1914),
    textPrimary = Color(0xFF1C1914),
    textSecondary = Color(0xFF4D4841),
    textMuted = Color(0xFF6E6860),
    textPlaceholder = Color(0xFF968F86),
    accent = Color(0xFFB48E28),
    accentHover = Color(0xFF9A771D),
    accentOn = Color(0xFFFFFFFF),
    accentSubtle = Color(0x17B48E28),
    navActiveBg = Color(0x17B48E28),
    navActiveText = Color(0xFF836414),
    positive = Color(0xFF15803D),
    positiveSubtle = Color(0x1715803D),
    warning = Color(0xFFB45309),
    warningSubtle = Color(0x17B45309),
    negative = Color(0xFFBE123C),
    negativeSubtle = Color(0x17BE123C),
    sky = Color(0xFF0369A1),
    skySubtle = Color(0x170369A1),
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

    // Synchronize system status & navigation bar icon luminance and window RTL direction with active theme & language
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val viewDir = if (langCode.isRtl) android.view.View.LAYOUT_DIRECTION_RTL else android.view.View.LAYOUT_DIRECTION_LTR
            view.layoutDirection = viewDir
            val window = (view.context as? Activity)?.window
            if (window != null) {
                window.decorView.layoutDirection = viewDir
                val controller = WindowCompat.getInsetsController(window, view)
                controller.isAppearanceLightStatusBars = !darkTheme
                controller.isAppearanceLightNavigationBars = !darkTheme
            }
        }
    }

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
