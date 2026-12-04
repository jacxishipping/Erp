package af.heratsalt.erp.util

import android.content.Context
import android.content.Intent
import android.graphics.*
import android.graphics.pdf.PdfDocument
import androidx.core.content.FileProvider
import af.heratsalt.erp.i18n.Localization
import af.heratsalt.erp.model.*
import java.io.File
import java.io.FileOutputStream

/**
 * Generates offline PDF weighbridge waybills (Bilty) with embedded QR verification code
 * and shares directly to WhatsApp or Android system share sheet via scoped FileProvider.
 */
object WaybillPdfExporter {

    fun generateWaybillPdf(
        context: Context,
        ticket: WeighbridgeTicket,
        settings: AppSettings,
        lang: LangCode,
    ): File {
        val dir = File(context.cacheDir, "waybills").apply { mkdirs() }
        val safeName = ticket.ticketNumber.replace(Regex("[^A-Za-z0-9_-]"), "_")
        val file = File(dir, "$safeName.pdf")

        val doc = PdfDocument()
        val pageInfo = PdfDocument.PageInfo.Builder(595, 842, 1).create() // A4 portrait
        val page = doc.startPage(pageInfo)
        val canvas = page.canvas

        val bgPaint = Paint().apply { color = Color.parseColor("#FAF8F4") }
        canvas.drawRect(0f, 0f, 595f, 842f, bgPaint)

        val headerBg = Paint().apply { color = Color.parseColor("#121110") }
        canvas.drawRect(0f, 0f, 595f, 118f, headerBg)

        val brassPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#D4B35A")
            textSize = 20f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val headerSub = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#EDECE8")
            textSize = 11f
        }
        val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#5E5A54")
            textSize = 11f
        }
        val valuePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1C1914")
            textSize = 13f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val monoPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1C1914")
            textSize = 13f
            typeface = Typeface.MONOSPACE
        }
        val linePaint = Paint().apply {
            color = Color.parseColor("#D6CFC2")
            strokeWidth = 1f
        }

        // Header
        canvas.drawText(settings.companyName, 36f, 44f, brassPaint)
        canvas.drawText("MoMP License: ${settings.mompLicenseNo}   |   TIN: ${settings.taxIdTin}", 36f, 68f, headerSub)
        canvas.drawText("DIGITAL WEIGHBRIDGE WAYBILL (KANTA BILTY)  •  ${ticket.scaleDeviceId}", 36f, 92f, headerSub)

        // Ticket number & status band
        var y = 152f
        canvas.drawText("Ticket Number", 36f, y, labelPaint)
        canvas.drawText("Status", 360f, y, labelPaint)
        y += 20f
        canvas.drawText(ticket.ticketNumber, 36f, y, monoPaint.apply { textSize = 18f; isFakeBoldText = true })
        val statusColor = when (ticket.status) {
            TicketStatus.ACTIVE -> Color.parseColor("#16A34A")
            TicketStatus.VOID_PENDING -> Color.parseColor("#D97706")
            TicketStatus.VOIDED -> Color.parseColor("#E11D48")
        }
        canvas.drawText(ticket.status.name, 360f, y, valuePaint.apply { color = statusColor })
        valuePaint.color = Color.parseColor("#1C1914")
        monoPaint.textSize = 13f
        monoPaint.isFakeBoldText = false

        y += 18f
        canvas.drawLine(36f, y, 559f, y, linePaint)
        y += 28f

        fun drawRow(leftLabel: String, leftVal: String, rightLabel: String, rightVal: String) {
            canvas.drawText(leftLabel, 36f, y, labelPaint)
            canvas.drawText(rightLabel, 310f, y, labelPaint)
            y += 18f
            canvas.drawText(leftVal, 36f, y, valuePaint)
            canvas.drawText(rightVal, 310f, y, valuePaint)
            y += 28f
        }

        drawRow("Truck Plate", ticket.truckPlate, "Direction", ticket.direction.name.replace('_', ' '))
        drawRow("Driver Name", ticket.driverName, "Driver Tazkira", ticket.driverTazkira.ifBlank { "—" })
        drawRow("Buyer / Counterparty", ticket.counterpartyName, "Payment", ticket.paymentMethod ?: "CASH")
        drawRow(
            "Salt Grade",
            Localization.saltGradeLabel(ticket.saltGrade, lang),
            "Destination",
            Localization.destinationLabel(ticket.destinationType, lang),
        )
        drawRow("Destination Detail", ticket.destinationDetail.ifBlank { "—" }, "Weigh-Out Timestamp", ticket.weighOutAt)

        canvas.drawLine(36f, y, 559f, y, linePaint)
        y += 26f

        // Weight & Value Box
        val boxPaint = Paint().apply { color = Color.parseColor("#EFECE4") }
        canvas.drawRoundRect(RectF(36f, y - 10f, 559f, y + 106f), 10f, 10f, boxPaint)

        y += 14f
        canvas.drawText("Gross Weight", 52f, y, labelPaint)
        canvas.drawText("Tare Weight", 215f, y, labelPaint)
        canvas.drawText("NET WEIGHT", 385f, y, labelPaint)
        y += 22f
        canvas.drawText(Localization.formatKg(ticket.grossWeightKg), 52f, y, monoPaint)
        canvas.drawText(Localization.formatKg(ticket.tareWeightKg), 215f, y, monoPaint)
        canvas.drawText(
            "${Localization.formatKg(ticket.netWeightKg)} (${Localization.formatMt(ticket.netWeightMt)})",
            385f,
            y,
            monoPaint.apply { isFakeBoldText = true },
        )
        monoPaint.isFakeBoldText = false

        y += 30f
        canvas.drawText("Unit Price", 52f, y, labelPaint)
        canvas.drawText("Total AFN", 215f, y, labelPaint)
        canvas.drawText("Total USD (FX ${ticket.lockedUsdToAfn})", 385f, y, labelPaint)
        y += 22f
        canvas.drawText(Localization.formatMoney(ticket.unitPriceAfnPerMt, CurrencyCode.AFN, ticket.lockedUsdToAfn) + "/MT", 52f, y, monoPaint)
        canvas.drawText(Localization.formatMoney(ticket.totalValueAfn, CurrencyCode.AFN, ticket.lockedUsdToAfn), 215f, y, monoPaint.apply { isFakeBoldText = true })
        canvas.drawText(Localization.formatMoney(ticket.totalValueAfn, CurrencyCode.USD, ticket.lockedUsdToAfn), 385f, y, monoPaint)
        monoPaint.isFakeBoldText = false

        // QR Verification Code
        y += 48f
        val qrPayload = QrCodeUtil.buildQrPayload(
            ticket.ticketNumber,
            ticket.truckPlate,
            ticket.netWeightKg,
            ticket.qrPayloadHash,
        )
        val qrBitmap = QrCodeUtil.generateQrBitmap(qrPayload, 260)
        canvas.drawBitmap(qrBitmap, null, RectF(36f, y, 186f, y + 150f), null)

        canvas.drawText("Anti-Fraud Verification Hash (SHA-256)", 206f, y + 26f, labelPaint)
        canvas.drawText(ticket.qrPayloadHash, 206f, y + 48f, monoPaint)
        canvas.drawText("Weighbridge Operator: ${ticket.operatorName}", 206f, y + 78f, valuePaint)
        if (!ticket.hawalaRef.isNullOrBlank()) {
            canvas.drawText("Hawala Reference: ${ticket.hawalaRef}", 206f, y + 102f, labelPaint)
        }
        if (!ticket.voidReason.isNullOrBlank()) {
            canvas.drawText("Void Reason: ${ticket.voidReason}", 206f, y + 126f, labelPaint)
        }

        // Signature lines
        y = 770f
        canvas.drawLine(36f, y, 220f, y, linePaint)
        canvas.drawLine(340f, y, 559f, y, linePaint)
        canvas.drawText("Weighbridge Clerk Signature", 36f, y + 18f, labelPaint)
        canvas.drawText("Driver / Security Gate Signature", 340f, y + 18f, labelPaint)

        doc.finishPage(page)
        FileOutputStream(file).use { doc.writeTo(it) }
        doc.close()
        return file
    }

    fun exportCsvReport(context: Context, fileName: String, csvContent: String): File {
        val dir = File(context.cacheDir, "exports").apply { mkdirs() }
        val file = File(dir, fileName)
        file.writeText(csvContent, Charsets.UTF_8)
        return file
    }

    fun shareFile(context: Context, file: File, mimeType: String, caption: String, preferWhatsApp: Boolean = false) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val baseIntent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_TEXT, caption)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }

        if (preferWhatsApp) {
            val waPackages = listOf("com.whatsapp", "com.whatsapp.w4b")
            val installedPkg = waPackages.firstOrNull { pkg ->
                runCatching { context.packageManager.getPackageInfo(pkg, 0) }.isSuccess
            }
            if (installedPkg != null) {
                baseIntent.setPackage(installedPkg)
                context.startActivity(baseIntent)
                return
            }
        }

        val chooser = Intent.createChooser(baseIntent, caption).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
    }
}
