package af.heratsalt.erp.util

import android.graphics.Bitmap
import android.graphics.Color
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import java.security.MessageDigest

object QrCodeUtil {
    /**
     * Deterministic SHA-256 verification hash matching the waybill anti-fraud contract.
     */
    fun computeWaybillHash(
        ticketNumber: String,
        truckPlate: String,
        netWeightKg: Double,
        weighOutAt: String,
    ): String {
        val raw = "$ticketNumber|${truckPlate.trim().uppercase()}|${netWeightKg.toLong()}|$weighOutAt"
        val bytes = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(Charsets.UTF_8))
        return bytes.joinToString("") { "%02X".format(it) }.take(24)
    }

    fun buildQrPayload(
        ticketNumber: String,
        truckPlate: String,
        netWeightKg: Double,
        hash: String,
    ): String = "HSM-KANTA|$ticketNumber|$truckPlate|${netWeightKg.toLong()}KG|$hash"

    fun generateQrBitmap(content: String, sizePx: Int = 512): Bitmap {
        val hints = mapOf(
            EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M,
            EncodeHintType.MARGIN to 2,
            EncodeHintType.CHARACTER_SET to "UTF-8",
        )
        val bitMatrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, sizePx, sizePx, hints)
        val pixels = IntArray(sizePx * sizePx)
        for (y in 0 until sizePx) {
            val offset = y * sizePx
            for (x in 0 until sizePx) {
                pixels[offset + x] = if (bitMatrix[x, y]) Color.BLACK else Color.WHITE
            }
        }
        return Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888).apply {
            setPixels(pixels, 0, sizePx, 0, 0, sizePx, sizePx)
        }
    }
}
