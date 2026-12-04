package af.heratsalt.erp.domain

import af.heratsalt.erp.model.ErpModule
import af.heratsalt.erp.model.UserRole

data class RolePermissions(
    val canViewFinancials: Boolean,
    val canViewAuditLogs: Boolean,
    val canCreateWeighbridge: Boolean,
    val canApproveVoidTicket: Boolean,
    val canRequestVoidTicket: Boolean,
    val canCreateExtractionLog: Boolean,
    val canViewCompliance: Boolean,
    val canManageProcessing: Boolean,
    val canManageInventory: Boolean,
    val canManageFinance: Boolean,
    val canManagePayroll: Boolean,
    val canLogHse: Boolean,
)

object Rbac {
    val permissionsByRole: Map<UserRole, RolePermissions> = mapOf(
        UserRole.MINE_OWNER to RolePermissions(
            canViewFinancials = true,
            canViewAuditLogs = true,
            canCreateWeighbridge = true,
            canApproveVoidTicket = true,
            canRequestVoidTicket = true,
            canCreateExtractionLog = true,
            canViewCompliance = true,
            canManageProcessing = true,
            canManageInventory = true,
            canManageFinance = true,
            canManagePayroll = true,
            canLogHse = true,
        ),
        UserRole.SITE_OPS_MANAGER to RolePermissions(
            canViewFinancials = false,
            canViewAuditLogs = true,
            canCreateWeighbridge = true,
            canApproveVoidTicket = true,
            canRequestVoidTicket = true,
            canCreateExtractionLog = true,
            canViewCompliance = true,
            canManageProcessing = true,
            canManageInventory = true,
            canManageFinance = false,
            canManagePayroll = false,
            canLogHse = true,
        ),
        UserRole.WEIGHBRIDGE_CLERK to RolePermissions(
            canViewFinancials = false,
            canViewAuditLogs = false,
            canCreateWeighbridge = true,
            canApproveVoidTicket = false,
            canRequestVoidTicket = true,
            canCreateExtractionLog = false,
            canViewCompliance = false,
            canManageProcessing = false,
            canManageInventory = false,
            canManageFinance = false,
            canManagePayroll = false,
            canLogHse = false,
        ),
        UserRole.WAREHOUSE_OFFICER to RolePermissions(
            canViewFinancials = false,
            canViewAuditLogs = false,
            canCreateWeighbridge = false,
            canApproveVoidTicket = false,
            canRequestVoidTicket = false,
            canCreateExtractionLog = false,
            canViewCompliance = false,
            canManageProcessing = true,
            canManageInventory = true,
            canManageFinance = false,
            canManagePayroll = false,
            canLogHse = false,
        ),
        UserRole.FINANCE_OFFICER to RolePermissions(
            canViewFinancials = true,
            canViewAuditLogs = true,
            canCreateWeighbridge = false,
            canApproveVoidTicket = false,
            canRequestVoidTicket = false,
            canCreateExtractionLog = false,
            canViewCompliance = true,
            canManageProcessing = false,
            canManageInventory = false,
            canManageFinance = true,
            canManagePayroll = true,
            canLogHse = false,
        ),
        UserRole.HSE_COMPLIANCE_OFFICER to RolePermissions(
            canViewFinancials = false,
            canViewAuditLogs = false,
            canCreateWeighbridge = false,
            canApproveVoidTicket = false,
            canRequestVoidTicket = false,
            canCreateExtractionLog = false,
            canViewCompliance = true,
            canManageProcessing = false,
            canManageInventory = false,
            canManageFinance = false,
            canManagePayroll = false,
            canLogHse = true,
        ),
    )

    fun permissions(role: UserRole): RolePermissions =
        permissionsByRole[role] ?: permissionsByRole.getValue(UserRole.WEIGHBRIDGE_CLERK)

    fun canAccessModule(role: UserRole, module: ErpModule): Boolean {
        val p = permissions(role)
        return when (module) {
            ErpModule.DASHBOARD, ErpModule.SETTINGS -> true
            ErpModule.WEIGHBRIDGE -> role != UserRole.HSE_COMPLIANCE_OFFICER
            ErpModule.EXTRACTION -> true
            ErpModule.PROCESSING, ErpModule.QC, ErpModule.STORES ->
                p.canManageProcessing || p.canManageInventory || role == UserRole.MINE_OWNER || role == UserRole.SITE_OPS_MANAGER
            ErpModule.EXPORTS ->
                p.canCreateWeighbridge || p.canManageFinance || p.canViewCompliance
            ErpModule.FINANCE, ErpModule.SALES, ErpModule.CUSTOMERS,
            ErpModule.ACCOUNTING, ErpModule.EXPENSES, ErpModule.SUPPLIERS, ErpModule.OBLIGATIONS ->
                p.canViewFinancials || p.canManageFinance || p.canViewCompliance
            ErpModule.REPORTS -> p.canViewFinancials || p.canViewCompliance || role == UserRole.SITE_OPS_MANAGER
            ErpModule.HR_HSE -> p.canLogHse || p.canManagePayroll || p.canCreateExtractionLog
            ErpModule.AUDIT -> p.canViewAuditLogs
            ErpModule.ADMIN_DATA -> role == UserRole.MINE_OWNER
        }
    }
}
