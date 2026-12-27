package com.zhanghanwen.epidemicchain.importing.parser;

public record DocumentBlock(
        int paragraphNo,
        Integer pageNo,
        String text
) {
}
