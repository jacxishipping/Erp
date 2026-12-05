using HeratSaltErp.Services;
using Xunit;

namespace HeratSaltErp.Tests;

public sealed class WaybillIntegrityTests
{
    [Fact]
    public void ServerSealIsFullHmacAndBindsTheWeight()
    {
        var previous = Environment.GetEnvironmentVariable("JWT_SECRET");
        try
        {
            Environment.SetEnvironmentVariable("JWT_SECRET", "waybill-test-secret-at-least-32-characters");
            var when = new DateTime(2026, 12, 5, 12, 0, 0, DateTimeKind.Utc);
            var first = PostgresLedger.Seal("KNT-2026-001845", "HRT-48291", 25000, when);
            var changed = PostgresLedger.Seal("KNT-2026-001845", "HRT-48291", 24000, when);

            Assert.Equal(64, first.Length);
            Assert.NotEqual(first, changed);
        }
        finally
        {
            Environment.SetEnvironmentVariable("JWT_SECRET", previous);
        }
    }
}
