package af.heratsalt.erp

import af.heratsalt.erp.domain.Rbac
import af.heratsalt.erp.model.ErpModule
import af.heratsalt.erp.model.UserRole
import af.heratsalt.erp.util.QrCodeUtil
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RbacAndQrTest {

    @Test
    fun enforcesRolePermissionBoundaries() {
        val clerk = Rbac.permissions(UserRole.WEIGHBRIDGE_CLERK)
        assertTrue(clerk.canCreateWeighbridge)
        assertTrue(clerk.canRequestVoidTicket)
        assertFalse(clerk.canApproveVoidTicket)
        assertFalse(clerk.canViewFinancials)

        val owner = Rbac.permissions(UserRole.MINE_OWNER)
        assertTrue(owner.canApproveVoidTicket)
        assertTrue(owner.canViewFinancials)
        assertTrue(owner.canViewAuditLogs)

        assertFalse(Rbac.canAccessModule(UserRole.HSE_COMPLIANCE_OFFICER, ErpModule.WEIGHBRIDGE))
        assertTrue(Rbac.canAccessModule(UserRole.HSE_COMPLIANCE_OFFICER, ErpModule.HR_HSE))
    }

    @Test
    fun marksOfflineWaybillsAsPendingInsteadOfCryptographicallyVerified() {
        val hash = QrCodeUtil.createPendingWaybillHash("11111111-1111-4111-8111-111111111111")
        assertTrue(hash.startsWith("OFFLINE-"))
        assertFalse(QrCodeUtil.isServerSeal(hash))
    }

    @Test
    fun parsesSharedPayloadAndRejectsChangedTicketFields() {
        val hash = "A".repeat(64)
        val raw = QrCodeUtil.buildQrPayload("KNT-2026-001842", "HRT-48291", 25000.0, hash)
        val parsed = QrCodeUtil.parseWaybillPayload(raw)
        val ticket = af.heratsalt.erp.domain.SeedData.initialState().weighbridgeTickets
            .first { it.ticketNumber == "KNT-2026-001842" }
            .copy(qrPayloadHash = hash)

        assertTrue(parsed != null)
        val verifiedPayload = parsed!!
        assertTrue(verifiedPayload.hasServerSeal)
        assertEquals("KNT-2026-001842", verifiedPayload.ticketNumber)
        assertEquals("HRT-48291", verifiedPayload.truckPlate)
        assertEquals(25000.0, verifiedPayload.netWeightKg, 0.0)
        assertTrue(verifiedPayload.matches(ticket))
        assertFalse(QrCodeUtil.parseWaybillPayload(raw.replace("25000", "24000"))!!.matches(ticket))
        assertFalse(QrCodeUtil.parseWaybillPayload(raw.replace(hash, "B".repeat(64)))!!.matches(ticket))
    }
}
