package com.smartcollab.auth.config;

import com.smartcollab.auth.model.Campus;
import com.smartcollab.auth.model.Role;
import com.smartcollab.auth.model.User;
import com.smartcollab.auth.repository.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;

@Configuration
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public DataInitializer(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        // Supprime uniquement les anciens comptes démo (@smartcollab.edu).
        // Les comptes créés par l'administrateur (étudiants, professeurs) sont conservés au redémarrage.
        List<User> existingUsers = userRepository.findAll();
        for (User user : existingUsers) {
            String mail = user.getEmail() == null ? "" : user.getEmail().toLowerCase();
            if (mail.endsWith("@smartcollab.edu")) {
                userRepository.delete(user);
                System.out.println("🗑️ [DataInitializer] Removed old demo user: " + user.getEmail());
            }
        }

        // Seed / ensure the unique Administrator user: admin@emsi-edu.ma with password "admin"
        User adminUser = userRepository.findByEmail("admin@emsi-edu.ma").orElse(null);
        if (adminUser == null) {
            adminUser = new User(
                    "admin@emsi-edu.ma",
                    passwordEncoder.encode("admin"),
                    "Direction",
                    "Admin EMSI",
                    Role.ADMIN,
                    Campus.ALL
            );
            adminUser.setBio("Administrateur général EMSI avec supervision globale sur tous les campus et utilisateurs.");
            userRepository.save(adminUser);
            System.out.println("✅ [DataInitializer] Created single admin user: admin@emsi-edu.ma (pwd: admin, role: ADMIN, campus: ALL)");
        } else {
            adminUser.setPasswordHash(passwordEncoder.encode("admin"));
            adminUser.setRole(Role.ADMIN);
            adminUser.setCampus(Campus.ALL);
            adminUser.setBio("Administrateur général EMSI avec supervision globale sur tous les campus et utilisateurs.");
            userRepository.save(adminUser);
            System.out.println("✅ [DataInitializer] Updated admin user password to 'admin' with all permissions (campus: ALL)");
        }
    }
}
