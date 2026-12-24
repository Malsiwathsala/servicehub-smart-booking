package com.servicehub.api.ai;

import java.util.List;
import org.springframework.ai.chat.messages.Message;

interface AiModel {
    boolean available();
    String generate(List<Message> context, AiTools.Session tools);
}
