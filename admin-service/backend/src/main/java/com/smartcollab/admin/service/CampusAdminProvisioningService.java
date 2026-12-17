package com.smartcollab.admin.service;

import com.smartcollab.admin.client.UserGateway;
import com.smartcollab.admin.dto.CampusAdminCreatedResponse;
import com.smartcollab.admin.dto.UserDto;
import com.smartcollab.admin.model.Campus;
import com.smartcollab.admin.model.Role;
import com.smartcollab.admin.model.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Gestion des administrateurs de campus (réservée au super ADMIN) :
 *  - rôle CAMPUS_ADMIN automatique, rattaché à UN campus précis (jamais ALL)
 *  - email      prenom.nom@emsi-edu.ma
 *  - mot de passe aléatoire (BCrypt en base ; en clair uniquement dans .env/admin et dans la réponse de création)
 *  - photo PNG enregistrée dans uploads/avatars/admin, son lien est stocké dans users.avatar_url
 *  - modification du profil (nom, prénom, campus, téléphone, photo, mot de passe) et suppression
 */
@Service
public class CampusAdminProvisioningService {

    private static final Logger log = LoggerFactory.getLogger(CampusAdminProvisioningService.class);

    private static final String EMAIL_DOMAIN = "@emsi-edu.ma";
    private static final String AVATAR_URL_PREFIX = "/uploads/avatars/admin/";
    private static final long MAX_PHOTO_BYTES = 2L * 1024 * 1024; // 2 Mo
    private static final byte[] PNG_MAGIC = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};

    private static final Pattern PERSON_NAME = Pattern.compile("^\\p{L}[\\p{L} '\\-]{0,49}$");
    private static final Pattern AVATAR_FILE = Pattern.compile("^[0-9a-fA-F\\-]{36}\\.png$");
    private static final Pattern SAFE_LOCAL_PART = Pattern.compile("^[a-z0-9.]{3,120}$");

    private static final String UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String LOWER = "abcdefghijkmnpqrstuvwxyz";
    private static final String DIGITS = "23456789";
    private static final String SYMBOLS = "!@%*?+_-";
    private static final int PASSWORD_LENGTH = 12;

    private final SecureRandom random = new SecureRandom();

    private final UserGateway userGateway;
    private final Path avatarDir;
    private final Path credentialsDir;

    public CampusAdminProvisioningService(
            UserGateway userGateway,
            @Value("${app.upload-dir:uploads}") String uploadDir,
            @Value("${app.credentials-dir:.env}") String credentialsDir
    ) {
        this.userGateway = userGateway;
        this.avatarDir = Paths.get(uploadDir, "avatars", "admin").toAbsolutePath().normalize();
        this.credentialsDir = Paths.get(credentialsDir, "admin").toAbsolutePath().normalize();
    }

    // ------------------------------------------------------------------ lecture / recherche

    /**
     * Liste des administrateurs de campus, filtrable par campus et/ou par texte (nom, prénom, email, téléphone).
     * Un champ vide n'est pas filtré.
     */
    public List<UserDto> search(String campusValue, String query) {
        Campus campus = (campusValue == null || campusValue.isBlank() || "ALL".equalsIgnoreCase(campusValue.trim()))
                ? null
                : cleanCampus(campusValue);
        String q = normalize(query);
        return userGateway.listAll().stream()
                .filter(u -> u.role() == Role.CAMPUS_ADMIN)
                .filter(u -> campus == null || u.campus() == campus)
                .filter(u -> q.isEmpty() || matches(u, q))
                .sorted(Comparator
                        .comparing((UserDto u) -> nullToEmpty(u.lastName()).toLowerCase(Locale.ROOT))
                        .thenComparing(u -> nullToEmpty(u.firstName()).toLowerCase(Locale.ROOT)))
                .toList();
    }

    private boolean matches(UserDto u, String q) {
        String campusText = u.campus() == null ? "" : u.campus().name() + " " + u.campus().getCode() + " " + u.campus().getDisplayName();
        String haystack = normalize(u.firstName() + " " + u.lastName() + " " + u.lastName() + " " + u.firstName()
                + " " + nullToEmpty(u.email()) + " " + nullToEmpty(u.phone()) + " " + campusText);
        return haystack.contains(q);
    }

    // ------------------------------------------------------------------ création

    public CampusAdminCreatedResponse createCampusAdmin(
            String lastName,
            String firstName,
            String sexe,
            String campusValue,
            String phone,
            MultipartFile photo
    ) {
        // ---------- Validation ----------
        String last = cleanPersonName(lastName, "Le nom");
        String first = cleanPersonName(firstName, "Le prénom");
        String gender = cleanGender(sexe);
        Campus campus = cleanCampus(campusValue);
        String phoneClean = StudentProvisioningService.cleanPhone(phone);
        byte[] photoBytes = readPng(photo);

        // ---------- Valeurs générées ----------
        String email = uniqueEmail(first, last);
        String rawPassword = generatePassword();

        // ---------- Photo -> uploads/avatars/admin ----------
        String filename = storeAvatar(photoBytes);
        Path avatarFile = avatarDir.resolve(filename);
        String avatarUrl = AVATAR_URL_PREFIX + filename;

        // ---------- Compte ----------
        User admin = new User(email, rawPassword, first, last, Role.CAMPUS_ADMIN, campus);
        admin.setSexe(gender);
        admin.setPhone(phoneClean);
        admin.setAvatarUrl(avatarUrl);

        User saved;
        try {
            saved = userGateway.saveAndFlush(admin);
        } catch (RuntimeException ex) {
            deleteQuietly(avatarFile); // pas de photo orpheline si l'insertion échoue
            throw ex;
        }

        // ---------- Dossier .env/admin (mot de passe en clair, pour transmission à l'administrateur) ----------
        writeCredentialsFile(last, first, email, campus, rawPassword);

        log.info("Administrateur de campus créé : {} ({})", email, campus); // jamais le mot de passe dans les logs
        return new CampusAdminCreatedResponse(userGateway.toDto(saved), email, rawPassword, avatarUrl);
    }

    // ------------------------------------------------------------------ modification

    /** Modifie le profil d'un administrateur de campus ; mot de passe et photo sont optionnels. L'email ne change jamais. */
    public UserDto updateCampusAdmin(
            UUID id,
            String lastName,
            String firstName,
            String campusValue,
            String phone,
            String newPassword,
            MultipartFile photo
    ) {
        User admin = findCampusAdmin(id);

        // ---------- Validation ----------
        String last = cleanPersonName(lastName, "Le nom");
        String first = cleanPersonName(firstName, "Le prénom");
        Campus campus = (campusValue == null || campusValue.isBlank()) ? admin.getCampus() : cleanCampus(campusValue);
        if (campus == null || campus == Campus.ALL) {
            throw bad("Campus invalide.");
        }
        String phoneClean = StudentProvisioningService.cleanPhone(phone);

        String rawPassword = newPassword == null ? "" : newPassword.trim();
        if (!rawPassword.isEmpty() && rawPassword.length() < 8) {
            throw bad("Le mot de passe doit contenir au moins 8 caractères.");
        }
        if (rawPassword.length() > 64) {
            throw bad("Le mot de passe est trop long (64 caractères maximum).");
        }

        boolean replacePhoto = photo != null && !photo.isEmpty();
        byte[] photoBytes = replacePhoto ? readPng(photo) : null;
        String oldAvatarUrl = admin.getAvatarUrl();
        String newAvatarUrl = replacePhoto ? AVATAR_URL_PREFIX + storeAvatar(photoBytes) : null;

        // ---------- Mise à jour ----------
        admin.setLastName(last);
        admin.setFirstName(first);
        admin.setCampus(campus);
        admin.setPhone(phoneClean);
        if (!rawPassword.isEmpty()) {
            admin.setPassword(rawPassword);
        }
        if (newAvatarUrl != null) {
            admin.setAvatarUrl(newAvatarUrl);
        }

        User saved;
        try {
            saved = userGateway.saveAndFlush(admin);
        } catch (RuntimeException ex) {
            if (newAvatarUrl != null) {
                deleteQuietly(avatarDir.resolve(newAvatarUrl.substring(newAvatarUrl.lastIndexOf('/') + 1)));
            }
            throw ex;
        }

        // L'ancienne photo n'est supprimée qu'une fois la base à jour
        if (newAvatarUrl != null) {
            deleteAvatarFile(oldAvatarUrl);
        }
        updateCredentialsFile(saved.getEmail(), last, first, campus, rawPassword.isEmpty() ? null : rawPassword);

        log.info("Administrateur de campus modifié : {}", saved.getEmail());
        return userGateway.toDto(saved);
    }

    // ------------------------------------------------------------------ suppression

    /** Supprime un compte CAMPUS_ADMIN, sa photo et son fichier d'identifiants. Jamais un ADMIN, un professeur ou un étudiant. */
    public void deleteCampusAdmin(UUID id) {
        User user = findCampusAdmin(id);
        String avatarUrl = user.getAvatarUrl();
        String email = user.getEmail();

        userGateway.delete(user);

        deleteAvatarFile(avatarUrl);
        String localPart = email.substring(0, email.indexOf('@'));
        if (SAFE_LOCAL_PART.matcher(localPart).matches()) {
            deleteQuietly(credentialsDir.resolve(localPart + ".env"));
        }
        log.info("Administrateur de campus supprimé : {}", email);
    }

    private User findCampusAdmin(UUID id) {
        User user = userGateway.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Administrateur introuvable."));
        if (user.getRole() != Role.CAMPUS_ADMIN) {
            throw bad("Seul un compte administrateur de campus peut être géré ici.");
        }
        return user;
    }

    // ------------------------------------------------------------------ validation

    private String cleanPersonName(String value, String label) {
        String v = value == null ? "" : value.trim().replaceAll("\\s+", " ");
        if (v.isEmpty()) {
            throw bad(label + " est requis.");
        }
        if (!PERSON_NAME.matcher(v).matches()) {
            throw bad(label + " contient des caractères non autorisés.");
        }
        return v;
    }

    private String cleanGender(String value) {
        String v = value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
        if (!v.equals("HOMME") && !v.equals("FEMME")) {
            throw bad("Le sexe doit être HOMME ou FEMME.");
        }
        return v;
    }

    private Campus cleanCampus(String value) {
        if (value == null || value.isBlank()) {
            throw bad("Le campus est requis.");
        }
        Campus campus;
        try {
            campus = Campus.fromString(value);
        } catch (IllegalArgumentException ex) {
            throw bad("Campus invalide.");
        }
        if (campus == null || campus == Campus.ALL) {
            throw bad("Campus invalide.");
        }
        return campus;
    }

    private byte[] readPng(MultipartFile photo) {
        if (photo == null || photo.isEmpty()) {
            throw bad("La photo (PNG) est obligatoire.");
        }
        if (photo.getSize() > MAX_PHOTO_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "La photo dépasse 2 Mo.");
        }
        byte[] bytes;
        try {
            bytes = photo.getBytes();
        } catch (IOException ex) {
            throw bad("Impossible de lire la photo.");
        }
        boolean isPng = bytes.length > PNG_MAGIC.length;
        for (int i = 0; isPng && i < PNG_MAGIC.length; i++) {
            if (bytes[i] != PNG_MAGIC[i]) {
                isPng = false;
            }
        }
        if (!isPng) {
            throw bad("La photo doit être au format PNG.");
        }
        try {
            if (ImageIO.read(new ByteArrayInputStream(bytes)) == null) {
                throw bad("Le fichier PNG est invalide.");
            }
        } catch (IOException ex) {
            throw bad("Le fichier PNG est invalide.");
        }
        return bytes;
    }

    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    // ------------------------------------------------------------------ génération

    private String uniqueEmail(String firstName, String lastName) {
        String base = slug(firstName) + "." + slug(lastName);
        String email = base + EMAIL_DOMAIN;
        int suffix = 2;
        while (userGateway.existsByEmail(email)) {
            email = base + suffix + EMAIL_DOMAIN;
            suffix++;
        }
        return email;
    }

    /** "Éléonore" -> "eleonore" ; "El Amrani" -> "elamrani" */
    private String slug(String value) {
        String s = Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]", "");
        if (s.isEmpty()) {
            throw bad("Le nom et le prénom doivent contenir des lettres latines pour générer l'adresse email.");
        }
        return s;
    }

    private String generatePassword() {
        String all = UPPER + LOWER + DIGITS + SYMBOLS;
        List<Character> chars = new ArrayList<>();
        chars.add(pick(UPPER));
        chars.add(pick(LOWER));
        chars.add(pick(DIGITS));
        chars.add(pick(SYMBOLS));
        while (chars.size() < PASSWORD_LENGTH) {
            chars.add(pick(all));
        }
        Collections.shuffle(chars, random);
        StringBuilder sb = new StringBuilder();
        chars.forEach(sb::append);
        return sb.toString();
    }

    private char pick(String alphabet) {
        return alphabet.charAt(random.nextInt(alphabet.length()));
    }

    private static String normalize(String value) {
        if (value == null) {
            return "";
        }
        return Normalizer.normalize(value.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT);
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    // ------------------------------------------------------------------ fichiers

    /** Enregistre la photo sous un nom aléatoire (jamais le nom envoyé par le client) et renvoie le nom du fichier. */
    private String storeAvatar(byte[] bytes) {
        try {
            Files.createDirectories(avatarDir);
            String filename = UUID.randomUUID() + ".png";
            Files.write(avatarDir.resolve(filename), bytes, StandardOpenOption.CREATE_NEW);
            return filename;
        } catch (IOException ex) {
            log.error("Enregistrement de la photo impossible", ex);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Impossible d'enregistrer la photo.");
        }
    }

    /** Supprime le fichier photo d'après son URL (jamais de chemin fourni par l'extérieur). */
    private void deleteAvatarFile(String avatarUrl) {
        if (avatarUrl == null || !avatarUrl.startsWith(AVATAR_URL_PREFIX)) {
            return;
        }
        String filename = avatarUrl.substring(avatarUrl.lastIndexOf('/') + 1);
        if (AVATAR_FILE.matcher(filename).matches()) {
            deleteQuietly(avatarDir.resolve(filename));
        }
    }

    private void writeCredentialsFile(String lastName, String firstName, String email, Campus campus, String password) {
        try {
            Files.createDirectories(credentialsDir);
            String localPart = email.substring(0, email.indexOf('@')); // prenom.nom : sans risque pour un nom de fichier
            Path file = credentialsDir.resolve(localPart + ".env");
            String content = "ROLE=CAMPUS_ADMIN\n"
                    + "CAMPUS=" + campus.name() + "\n"
                    + "NOM=" + lastName + "\n"
                    + "PRENOM=" + firstName + "\n"
                    + "EMAIL=" + email + "\n"
                    + "PASSWORD=" + password + "\n";
            Files.writeString(file, content, StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
            try {
                Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
            } catch (UnsupportedOperationException | IOException ignored) {
                // Windows : pas de permissions POSIX
            }
        } catch (IOException ex) {
            // Le compte est déjà créé : on ne bloque pas, le mot de passe est de toute façon renvoyé au super admin
            log.error("Écriture du fichier .env/admin impossible pour {}", email, ex);
        }
    }

    /** Garde le fichier .env/admin cohérent (nom, prénom, campus, et mot de passe s'il a été changé). Sans effet si le fichier n'existe pas. */
    private void updateCredentialsFile(String email, String lastName, String firstName, Campus campus, String newPassword) {
        String localPart = email.substring(0, email.indexOf('@'));
        if (!SAFE_LOCAL_PART.matcher(localPart).matches()) {
            return;
        }
        Path file = credentialsDir.resolve(localPart + ".env");
        if (!Files.isRegularFile(file)) {
            return;
        }
        try {
            List<String> lines = new ArrayList<>();
            for (String line : Files.readAllLines(file, StandardCharsets.UTF_8)) {
                if (line.startsWith("NOM=")) {
                    lines.add("NOM=" + lastName);
                } else if (line.startsWith("PRENOM=")) {
                    lines.add("PRENOM=" + firstName);
                } else if (line.startsWith("CAMPUS=")) {
                    lines.add("CAMPUS=" + campus.name());
                } else if (newPassword != null && line.startsWith("PASSWORD=")) {
                    lines.add("PASSWORD=" + newPassword);
                } else {
                    lines.add(line);
                }
            }
            Files.writeString(file, String.join("\n", lines) + "\n", StandardCharsets.UTF_8);
        } catch (IOException ex) {
            log.warn("Mise à jour du fichier .env/admin impossible pour {}", email, ex);
        }
    }

    private void deleteQuietly(Path file) {
        try {
            Files.deleteIfExists(file);
        } catch (IOException ignored) {
            // rien à faire
        }
    }
}
