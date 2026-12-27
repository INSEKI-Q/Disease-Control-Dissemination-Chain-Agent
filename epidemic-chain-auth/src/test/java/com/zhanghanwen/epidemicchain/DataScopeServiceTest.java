package com.zhanghanwen.epidemicchain;

import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.service.DataScope;
import com.zhanghanwen.epidemicchain.auth.service.DataScopeService;
import com.zhanghanwen.epidemicchain.auth.service.DataScopeType;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class DataScopeServiceTest {

    private final DataScopeService dataScopeService = new DataScopeService();

    @Test
    void allScopeCanAccessAnyData() {
        LoginUser admin = user("CRM_ALL", "ALL", "CDC000", "330000");

        assertThat(dataScopeService.resolve(admin).type()).isEqualTo(DataScopeType.ALL);
        assertThat(dataScopeService.canAccess(admin, "CDC9999", "999999")).isTrue();
    }

    @Test
    void orgScopeMatchesOrgCodeOnly() {
        LoginUser dataAdmin = user("ALL", "CDC3301", "CDC3301", "330100");

        DataScope scope = dataScopeService.resolve(dataAdmin);
        assertThat(scope.type()).isEqualTo(DataScopeType.ORG);
        assertThat(dataScopeService.canAccess(dataAdmin, "CDC3301", "330100")).isTrue();
        assertThat(dataScopeService.canAccess(dataAdmin, "CDC3302", "330100")).isFalse();
    }

    @Test
    void regionScopeMatchesRegionCodeOnly() {
        LoginUser reviewer = user("ALL", "330100", "CDC3301", "330100");

        DataScope scope = dataScopeService.resolve(reviewer);
        assertThat(scope.type()).isEqualTo(DataScopeType.REGION);
        assertThat(dataScopeService.canAccess(reviewer, "CDC9999", "330100")).isTrue();
        assertThat(dataScopeService.canAccess(reviewer, "CDC3301", "330200")).isFalse();
    }

    @Test
    void unknownScopeDeniesAccess() {
        LoginUser user = user("研判复核人员", "SOMETHING_ELSE", "CDC3301", "330100");

        assertThat(dataScopeService.resolve(user).type()).isEqualTo(DataScopeType.NONE);
        assertThat(dataScopeService.canAccess(user, "CDC3301", "330100")).isFalse();
    }

    private LoginUser user(String roleCode, String dataScope, String orgCode, String regionCode) {
        return new LoginUser(
                1L, "tester", "hash", "测试用户", orgCode, regionCode, "ACTIVE",
                roleCode, dataScope, List.of("link:initial_review")
        );
    }
}
