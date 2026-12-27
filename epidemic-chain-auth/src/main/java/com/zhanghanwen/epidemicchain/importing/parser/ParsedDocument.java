package com.zhanghanwen.epidemicchain.importing.parser;

import java.util.List;

public record ParsedDocument(
        String documentType,
        List<DocumentBlock> blocks
) {
}
