package com.smartcollab.auth.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Migration automatique et idempotente au demarrage.
 *
 * Avec Hibernate 6 + MySQL, une colonne @Enumerated(STRING) creee par une ancienne version est un ENUM natif
 * ('STUDENT','PROFESSOR','ADMIN') : ddl-auto=update ne la modifie jamais, donc l'insertion du nouveau role
 * CAMPUS_ADMIN echouerait ("Data truncated for column 'role'"). On la convertit en VARCHAR(30) : les valeurs
 * existantes sont conservees. Sans effet si la colonne est deja un VARCHAR.
 */
@Component
@Order(0)
public class SchemaMigration implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(SchemaMigration.class);

    private final JdbcTemplate jdbc;

    public SchemaMigration(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(String... args) {
        try {
            jdbc.execute("ALTER TABLE users MODIFY COLUMN role VARCHAR(30) NOT NULL");
            log.info("[SchemaMigration] users.role est un VARCHAR(30) (roles supportes : STUDENT, PROFESSOR, ADMIN, CAMPUS_ADMIN)");
        } catch (Exception ex) {
            log.warn("[SchemaMigration] Conversion de users.role ignoree : {}. Si la creation d'un admin de campus echoue, "
                    + "executez : ALTER TABLE users MODIFY COLUMN role VARCHAR(30) NOT NULL;", ex.getMessage());
        }
    }
}
