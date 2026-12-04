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
    fun generatesDeterministicWaybillHash() {
        val h1 = QrCodeUtil.computeWaybillHash("KNT-2026-001842", "hrt-48291", 25000.0, "2026-12-04T07:45:00Z")
        val h2 = QrCodeUtil.computeWaybillHash("KNT-2026-001842", "HRT-48291", 25000.0, "2026-12-04T07:45:00Z")
        assertEquals(24, h1.length)
        assertEquals(h1, h2)
    }
}
