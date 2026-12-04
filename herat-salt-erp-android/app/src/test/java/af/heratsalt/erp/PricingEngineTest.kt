package af.heratsalt.erp

import af.heratsalt.erp.domain.PricingEngine
import af.heratsalt.erp.model.CurrencyCode
import af.heratsalt.erp.model.DestinationType
import af.heratsalt.erp.model.SaltGrade
import af.heratsalt.erp.model.TonnageContract
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PricingEngineTest {

    @Test
    fun calculatesCostPlusAndVolumeDiscountMatchingWeb() {
        val quote = PricingEngine.calculateSaltPriceQuote(
            customerName = "Walk-in Buyer",
            saltGrade = SaltGrade.REFINED_IODIZED_25KG,
            destination = DestinationType.ISLAM_QALA_EXPORT,
            quantityMt = 120.0,
            targetMarginPct = 25.0,
            usdToAfn = 71.5,
        )

        // Extraction 1420 + Proc 1500 + Pack 780 + Royalty 350 + Freight 950 = 5000 AFN/MT
        assertEquals(5000.0, quote.landedCostPerMtAfn, 0.01)
        assertEquals(5.0, quote.volumeDiscountPct, 0.01)
        // 5000 * 1.25 * 0.95 = 5937.5 -> 5938 AFN/MT
        assertEquals(5938.0, quote.finalUnitPriceAfn, 0.01)
        assertEquals(5938.0 * 120.0, quote.totalOrderAfn, 0.01)
        assertTrue(quote.estimatedProfitAfn > 0.0)
    }

    @Test
    fun appliesActiveCustomerContractPriceBeforeVolumeDiscount() {
        val contract = TonnageContract(
            id = "ctr-1",
            contractCode = "CTR-2026-ISQ-01",
            customerName = "Khorasan Food Industries",
            saltGrade = SaltGrade.REFINED_IODIZED_25KG,
            contractedMt = 1000.0,
            deliveredMt = 200.0,
            tierPriceAfnPerMt = 6650.0,
            currency = CurrencyCode.USD,
            validUntil = "2027-06-30",
            status = "ACTIVE",
        )
        val quote = PricingEngine.calculateSaltPriceQuote(
            customerName = "khorasan food industries",
            saltGrade = SaltGrade.REFINED_IODIZED_25KG,
            destination = DestinationType.ISLAM_QALA_EXPORT,
            quantityMt = 60.0,
            targetMarginPct = 30.0,
            usdToAfn = 71.5,
            contracts = listOf(contract),
        )

        assertTrue(quote.pricingSource.startsWith("Contract CTR-2026-ISQ-01"))
        assertEquals(2.5, quote.volumeDiscountPct, 0.01)
        // 6650 * 0.975 = 6483.75 -> 6484
        assertEquals(6484.0, quote.finalUnitPriceAfn, 0.01)
    }
}
