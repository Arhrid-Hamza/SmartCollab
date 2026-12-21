package com.smartcollab.chat.crypto;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Chiffre à l'écriture en base, déchiffre à la lecture : le reste du code manipule le texte normal. */
@Component
@Converter
public class EncryptedTextConverter implements AttributeConverter<String, String> {

    private final MessageCipher cipher;

    public EncryptedTextConverter(@Value("${chat.encryption-key}") String key) {
        this.cipher = new MessageCipher(key);
    }

    @Override
    public String convertToDatabaseColumn(String plain) {
        return cipher.encrypt(plain);
    }

    @Override
    public String convertToEntityAttribute(String stored) {
        return cipher.decrypt(stored);
    }
}
