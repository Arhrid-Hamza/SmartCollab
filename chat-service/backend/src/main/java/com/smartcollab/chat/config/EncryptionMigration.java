package com.smartcollab.chat.config;

import com.smartcollab.chat.crypto.EncryptedTextConverter;
import com.smartcollab.chat.crypto.MessageCipher;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Au démarrage : met à jour le schéma legacy et chiffre les anciens messages restés en clair. */
@Component
public class EncryptionMigration implements ApplicationRunner {

    private final JdbcTemplate jdbc;
    private final EncryptedTextConverter converter;

    public EncryptionMigration(JdbcTemplate jdbc, EncryptedTextConverter converter) {
        this.jdbc = jdbc;
        this.converter = converter;
    }

    @Override
    public void run(ApplicationArguments args) {
        String type = jdbc.queryForObject("SELECT DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() "
                + "AND TABLE_NAME = 'chat_messages' AND COLUMN_NAME = 'content'", String.class);
        if (!"text".equalsIgnoreCase(type)) {
            jdbc.execute("ALTER TABLE chat_messages MODIFY content TEXT");
        }
        jdbc.update("UPDATE chat_messages SET channel = 'TEAM' WHERE channel IS NULL OR channel = ''");
        // anciens noms des canaux : sans cela, les messages écrits avant ne s'affichent plus
        jdbc.update("UPDATE chat_messages SET channel = 'TEAM' WHERE channel = 'GROUP'");
        jdbc.update("UPDATE chat_messages SET channel = 'PROF_TEAM' WHERE channel = 'PROF'");
        jdbc.update("UPDATE chat_messages SET message_type = 'MESSAGE' WHERE message_type IS NULL OR message_type = ''");
        jdbc.update("UPDATE chat_messages SET sender_role = 'STUDENT' WHERE sender_role IS NULL OR sender_role = ''");
        jdbc.queryForList("SELECT id, content FROM chat_messages WHERE content IS NOT NULL AND content NOT LIKE ?",
                        MessageCipher.PREFIX + "%")
                .forEach(row -> jdbc.update("UPDATE chat_messages SET content = ? WHERE id = ?",
                        converter.convertToDatabaseColumn((String) row.get("content")), row.get("id")));
    }
}
