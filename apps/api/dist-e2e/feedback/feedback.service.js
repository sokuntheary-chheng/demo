var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var FeedbackService_1;
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error.js';
const TOPIC_LABELS = {
    overall: 'Overall experience',
    assessment: 'Location assessment',
    data: 'Data accuracy',
    feature: 'Feature request',
    problem: 'Report a problem',
    other: 'Other',
};
const PROVIDER_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Where2Open <onboarding@resend.dev>';
const TIMEOUT_MS = 8000;
let FeedbackService = FeedbackService_1 = class FeedbackService {
    config;
    log = new Logger(FeedbackService_1.name);
    fetchImpl = (input, init) => fetch(input, init);
    constructor(config) {
        this.config = config;
    }
    async submit(input) {
        if (input.website)
            return;
        const apiKey = this.config.get('RESEND_API_KEY');
        const to = this.config.get('FEEDBACK_TO_EMAIL');
        if (!apiKey || !to) {
            this.log.warn('Feedback is not configured: set RESEND_API_KEY and FEEDBACK_TO_EMAIL');
            throw new ApiError(503, 'feedback_unavailable', 'Feedback cannot be sent right now. Please try again later.');
        }
        const label = TOPIC_LABELS[input.topic];
        const subject = `Where2Open feedback: ${label}${input.rating ? ` (${input.rating}/5)` : ''}`;
        const text = [
            `Topic: ${label}`,
            `Rating: ${input.rating ? `${input.rating} of 5` : 'not given'}`,
            `Reply email: ${input.email ?? 'not given'}`,
            '',
            input.message,
        ].join('\n');
        let status;
        try {
            const res = await this.fetchImpl(PROVIDER_URL, {
                method: 'POST',
                headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
                body: JSON.stringify({
                    from: this.config.get('FEEDBACK_FROM_EMAIL') || DEFAULT_FROM,
                    to: [to],
                    subject,
                    text,
                    ...(input.email ? { reply_to: input.email } : {}),
                }),
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
            status = res.status;
        }
        catch {
            this.log.warn('The mail provider could not be reached');
            throw new ApiError(502, 'feedback_failed', 'Your feedback could not be sent. Please try again.');
        }
        if (status < 200 || status >= 300) {
            this.log.warn(`The mail provider answered ${status}`);
            throw new ApiError(502, 'feedback_failed', 'Your feedback could not be sent. Please try again.');
        }
    }
};
FeedbackService = FeedbackService_1 = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [ConfigService])
], FeedbackService);
export { FeedbackService };
//# sourceMappingURL=feedback.service.js.map