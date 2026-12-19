package taleo.apiroot.api;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.assertEquals;
@SpringBootTest
class TaleoApplicationTest {
    @Autowired JdbcTemplate jdbc;
    @Test void migrationsCreateIdentityTables() {
        assertEquals(3, jdbc.queryForObject("select count(*) from information_schema.tables where table_schema='public' and table_name in ('accounts','role_profiles','sessions')", Integer.class));
    }
}
