package af.heratsalt.erp.domain

import af.heratsalt.erp.model.DestinationType
import af.heratsalt.erp.model.SaltGrade
import af.heratsalt.erp.model.TonnageContract
import kotlin.math.max
import kotlin.math.roundToLong

data class GradeCostProfile(
    val extractionAfn: Double,
    val processingIodineAfn: Double,
    val packagingAfn: Double,
    val standardListPriceAfn: Double,
)

data class PriceQuote(
    val extractionAfn: Double,
    val processingIodineAfn: Double,
    val packagingAfn: Double,
    val mompRoyaltyAfn: Double,
    val transportAfn: Double,
    val landedCostPerMtAfn: Double,
    val volumeDiscountPct: Double,
    val targetMarginPct: Double,
    val finalUnitPriceAfn: Double,
    val finalUnitPriceUsd: Double,
    val totalOrderAfn: Double,
    val totalOrderUsd: Double,
    val estimatedProfitAfn: Double,
    val pricingSource: String,
)

/**
 * Exact Kotlin port of herat-salt-erp/src/lib/pricing-engine.ts.
 */
object PricingEngine {
    const val MOMP_ROYALTY_AFN_PER_MT = 350.0

    val gradeCostProfiles: Map<SaltGrade, GradeCostProfile> = mapOf(
        SaltGrade.INDUSTRIAL_RAW_ROCK to GradeCostProfile(1150.0, 0.0, 0.0, 3200.0),
        SaltGrade.DEICING_CHEMICAL to GradeCostProfile(1200.0, 250.0, 150.0, 3600.0),
        SaltGrade.LIVESTOCK_SALT_BLOCK to GradeCostProfile(1300.0, 950.0, 450.0, 5400.0),
        SaltGrade.REFINED_IODIZED_50KG to GradeCostProfile(1420.0, 1450.0, 620.0, 6500.0),
        SaltGrade.REFINED_IODIZED_25KG to GradeCostProfile(1420.0, 1500.0, 780.0, 6800.0),
        SaltGrade.REFINED_IODIZED_1KG to GradeCostProfile(1420.0, 1750.0, 1400.0, 8400.0),
    )

    val destinationFreightAfn: Map<DestinationType, Double> = mapOf(
        DestinationType.HERAT_LOCAL to 450.0,
        DestinationType.DOMESTIC_PROVINCE to 1250.0,
        DestinationType.ISLAM_QALA_EXPORT to 950.0,
        DestinationType.TORGHUNDI_EXPORT to 1100.0,
    )

    fun getVolumeDiscountPct(quantityMt: Double): Double = when {
        quantityMt >= 500.0 -> 8.0
        quantityMt >= 100.0 -> 5.0
        quantityMt >= 50.0 -> 2.5
        else -> 0.0
    }

    fun calculateSaltPriceQuote(
        customerName: String,
        saltGrade: SaltGrade,
        destination: DestinationType,
        quantityMt: Double,
        targetMarginPct: Double,
        usdToAfn: Double,
        contracts: List<TonnageContract> = emptyList(),
        royaltyRateAfnPerMt: Double = MOMP_ROYALTY_AFN_PER_MT,
    ): PriceQuote {
        val profile = gradeCostProfiles.getValue(saltGrade)
        val transportAfn = destinationFreightAfn[destination] ?: 450.0
        val landedCostPerMtAfn =
            profile.extractionAfn +
                profile.processingIodineAfn +
                profile.packagingAfn +
                royaltyRateAfnPerMt +
                transportAfn

        val volumeDiscountPct = getVolumeDiscountPct(quantityMt)
        val normalizedCustomer = customerName.trim().lowercase()
        val contract = contracts.firstOrNull {
            it.customerName.trim().lowercase() == normalizedCustomer &&
                it.saltGrade == saltGrade &&
                it.status.equals("ACTIVE", ignoreCase = true)
        }

        val finalUnitPriceAfn: Double
        val pricingSource: String

        if (contract != null) {
            finalUnitPriceAfn = (contract.tierPriceAfnPerMt * (1.0 - volumeDiscountPct / 100.0))
                .roundToLong().toDouble()
            pricingSource = "Contract ${contract.contractCode}" +
                if (volumeDiscountPct > 0) " (-$volumeDiscountPct% vol)" else ""
        } else {
            val costPlus = landedCostPerMtAfn * (1.0 + max(0.0, targetMarginPct) / 100.0)
            finalUnitPriceAfn = (costPlus * (1.0 - volumeDiscountPct / 100.0))
                .roundToLong().toDouble()
            pricingSource = "Cost-Plus (${targetMarginPct.toInt()}% margin" +
                (if (volumeDiscountPct > 0) ", -$volumeDiscountPct% vol)" else ")")
        }

        val fx = if (usdToAfn > 0.0) usdToAfn else 71.5
        val qty = max(0.0, quantityMt)
        val totalOrderAfn = (finalUnitPriceAfn * qty).roundToLong().toDouble()
        val estimatedProfitAfn = ((finalUnitPriceAfn - landedCostPerMtAfn) * qty).roundToLong().toDouble()

        return PriceQuote(
            extractionAfn = profile.extractionAfn,
            processingIodineAfn = profile.processingIodineAfn,
            packagingAfn = profile.packagingAfn,
            mompRoyaltyAfn = royaltyRateAfnPerMt,
            transportAfn = transportAfn,
            landedCostPerMtAfn = landedCostPerMtAfn,
            volumeDiscountPct = volumeDiscountPct,
            targetMarginPct = targetMarginPct,
            finalUnitPriceAfn = finalUnitPriceAfn,
            finalUnitPriceUsd = ((finalUnitPriceAfn / fx) * 100.0).roundToLong() / 100.0,
            totalOrderAfn = totalOrderAfn,
            totalOrderUsd = ((totalOrderAfn / fx) * 100.0).roundToLong() / 100.0,
            estimatedProfitAfn = estimatedProfitAfn,
            pricingSource = pricingSource,
        )
    }
}
