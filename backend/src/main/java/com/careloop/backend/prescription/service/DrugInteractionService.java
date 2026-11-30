package com.careloop.backend.prescription.service;

import com.careloop.backend.prescription.dto.InteractionWarningDto;
import com.careloop.backend.prescription.model.DrugInteraction;
import com.careloop.backend.prescription.model.InteractionSeverity;
import com.careloop.backend.prescription.repository.DrugInteractionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
@RequiredArgsConstructor
public class DrugInteractionService {

    private final DrugInteractionRepository interactionRepository;

    public List<InteractionWarningDto> checkDrugList(List<String> newDrugs, List<String> existingActiveDrugs) {
        List<InteractionWarningDto> warnings = new ArrayList<>();
        Set<String> checkedPairs = new HashSet<>();

        List<String> allDrugs = new ArrayList<>();
        if (newDrugs != null) {
            allDrugs.addAll(newDrugs);
        }
        if (existingActiveDrugs != null) {
            allDrugs.addAll(existingActiveDrugs);
        }

        if (newDrugs == null) {
            return warnings;
        }

        for (String newDrug : newDrugs) {
            for (String otherDrug : allDrugs) {
                if (newDrug == null || otherDrug == null) {
                    continue;
                }
                String a = newDrug.trim();
                String b = otherDrug.trim();
                if (a.equalsIgnoreCase(b)) {
                    continue;
                }
                String pairKey = a.toLowerCase().compareTo(b.toLowerCase()) <= 0
                        ? a.toLowerCase() + "|" + b.toLowerCase()
                        : b.toLowerCase() + "|" + a.toLowerCase();
                if (!checkedPairs.add(pairKey)) {
                    continue;
                }

                Optional<DrugInteraction> found = interactionRepository.findPair(a, b);
                if (found.isPresent()) {
                    DrugInteraction di = found.get();
                    warnings.add(InteractionWarningDto.builder()
                            .drugA(a)
                            .drugB(b)
                            .severity(di.getSeverity())
                            .message(di.getDescription())
                            .build());
                } else {
                    warnings.add(InteractionWarningDto.builder()
                            .drugA(a)
                            .drugB(b)
                            .severity(InteractionSeverity.UNKNOWN)
                            .message("Unknown interaction profile — ask doctor or pharmacist before combining.")
                            .build());
                }
            }
        }
        return warnings;
    }
}
