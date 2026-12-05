package af.heratsalt.erp.util

import android.graphics.Bitmap
import android.graphics.Color
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel

data class WaybillQrPayload(
    val ticketNumber: String,
    val truckPlate: String,
    val netWeightKg: Double,
    val hash: String,
) {
    val hasServerSeal: Boolean
        get() = QrCodeUtil.isServerSeal(hash)

    fun matches(ticket: af.heratsalt.erp.model.WeighbridgeTicket): Boolean =
        ticketNumber.equals(ticket.ticketNumber, ignoreCase = true) &&
            truckPlate.equals(ticket.truckPlate, ignoreCase = true) &&
            netWeightKg.toLong() == ticket.netWeightKg.toLong() &&
            hash.equals(ticket.qrPayloadHash, ignoreCase = true)
}

object QrCodeUtil {
    fun createPendingWaybillHash(clientSyncId: String): String =
        "OFFLINE-${clientSyncId.replace("-", "").take(12).uppercase()}"

    fun isServerSeal(hash: String): Boolean = hash.matches(Regex("^[0-9A-Fa-f]{64}$"))

    fun buildQrPayload(
        ticketNumber: String,
        truckPlate: String,
        netWeightKg: Double,
        hash: String,
    ): String = JsonObject().apply {
        addProperty("tkt", ticketNumber)
        addProperty("plate", truckPlate)
        addProperty("netKg", netWeightKg.toLong())
        addProperty("hash", hash)
    }.toString()

    fun parseWaybillPayload(raw: String): WaybillQrPayload? {
        val cleaned = raw.trim()
        if (cleaned.startsWith("{")) {
            try {
                val json = JsonParser.parseString(cleaned).asJsonObject
                val ticketNumber = json.get("tkt")?.asString?.trim() ?: return null
                val truckPlate = json.get("plate")?.asString?.trim() ?: return null
                val hash = json.get("hash")?.asString?.trim() ?: return null
                val netElement = json.get("netKg") ?: return null
                if (!netElement.isJsonPrimitive || !netElement.asJsonPrimitive.isNumber) return null
                return WaybillQrPayload(ticketNumber, truckPlate, netElement.asDouble, hash)
            } catch (_: Exception) {
                return null
            }
        }

        val parts = cleaned.split("|")
        if (parts.size != 5 || (parts[0] != "HSM-KANTA" && parts[0] != "HERAT-SALT")) return null
        val netWeightKg = parts[3].removeSuffix("KG").removeSuffix("kg").toDoubleOrNull() ?: return null
        return WaybillQrPayload(parts[1], parts[2], netWeightKg, parts[4])
    }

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
