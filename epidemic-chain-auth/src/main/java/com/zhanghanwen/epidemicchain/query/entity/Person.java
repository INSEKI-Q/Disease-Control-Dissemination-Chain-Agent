package com.zhanghanwen.epidemicchain.query.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@TableName("person")
public class Person {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String personCode;
    private String name;
    private String idCardCipher;
    private String idCardHash;
    private String phoneCipher;
    private String sex;
    private LocalDate birthDate;
    private Integer age;
    private String address;
    private String regionCode;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
