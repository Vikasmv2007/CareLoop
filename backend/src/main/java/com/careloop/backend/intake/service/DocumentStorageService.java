package com.careloop.backend.intake.service;

import com.careloop.backend.common.exception.BusinessRuleException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

@Service
public class DocumentStorageService {

    private static final long MAX_FILE_SIZE_BYTES = 5L * 1024L * 1024L;
    private final Path uploadRoot;

    public DocumentStorageService(@Value("${careloop.storage.upload-dir}") String uploadDir) {
        this.uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
    }

    public record StoredFile(String storedFilename, String storagePath, String normalizedContentType, long size) {}

    public StoredFile storeReport(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessRuleException("Uploaded report file cannot be empty.");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new BusinessRuleException("Uploaded report exceeds the maximum size limit of 5 MB.");
        }

        String contentType = file.getContentType();
        if (contentType == null) {
            throw new BusinessRuleException("Content type is required. Only PDF and JPG files are allowed.");
        }

        String normalizedType = contentType.toLowerCase();
        if ("image/jpg".equals(normalizedType)) {
            normalizedType = "image/jpeg";
        }
        if (!"application/pdf".equals(normalizedType) && !"image/jpeg".equals(normalizedType)) {
            throw new BusinessRuleException("Invalid file type. Only PDF and JPG files are allowed.");
        }

        validateMagicBytes(file, normalizedType);

        String extension = "application/pdf".equals(normalizedType) ? ".pdf" : ".jpg";
        String randomFilename = UUID.randomUUID() + extension;

        try {
            Files.createDirectories(uploadRoot);
            Path targetPath = uploadRoot.resolve(randomFilename).normalize();
            if (!targetPath.startsWith(uploadRoot)) {
                throw new BusinessRuleException("Invalid storage path.");
            }
            try (InputStream is = file.getInputStream()) {
                Files.copy(is, targetPath, StandardCopyOption.REPLACE_EXISTING);
            }
            return new StoredFile(randomFilename, targetPath.toString(), normalizedType, file.getSize());
        } catch (IOException e) {
            throw new IllegalStateException("Could not store uploaded report file.", e);
        }
    }

    private void validateMagicBytes(MultipartFile file, String normalizedType) {
        try (InputStream is = file.getInputStream()) {
            byte[] header = new byte[4];
            int bytesRead = is.read(header);
            if (bytesRead < 3) {
                throw new BusinessRuleException("File content is invalid or corrupted.");
            }
            if ("application/pdf".equals(normalizedType)) {
                if (bytesRead < 4 || header[0] != 0x25 || header[1] != 0x50 || header[2] != 0x44 || header[3] != 0x46) {
                    throw new BusinessRuleException("File signature does not match a valid PDF document.");
                }
            } else if ("image/jpeg".equals(normalizedType)) {
                if ((header[0] & 0xFF) != 0xFF || (header[1] & 0xFF) != 0xD8 || (header[2] & 0xFF) != 0xFF) {
                    throw new BusinessRuleException("File signature does not match a valid JPG image.");
                }
            }
        } catch (IOException e) {
            throw new BusinessRuleException("Could not inspect uploaded file.");
        }
    }
}
