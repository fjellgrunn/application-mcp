import { z } from "zod";
import { Journal } from "./journal.js";
import { type Grant, type Source, type Question } from "./provider.js";
export declare const args: {
    ask: z.ZodObject<{
        required: z.ZodObject<{
            linux: z.ZodInt;
            mac: z.ZodInt;
            win: z.ZodInt;
        }, z.core.$strict>;
        detail: z.ZodBoolean;
    }, z.core.$strict>;
    refine: z.ZodObject<{
        required: z.ZodObject<{
            linux: z.ZodInt;
            mac: z.ZodInt;
            win: z.ZodInt;
        }, z.core.$strict>;
        detail: z.ZodBoolean;
    }, z.core.$strict>;
    excerpt: z.ZodObject<{
        shard: z.ZodEnum<{
            mac: "mac";
            linux: "linux";
            win: "win";
        }>;
        id: z.ZodInt;
        rev: z.ZodInt;
    }, z.core.$strict>;
    propose: z.ZodObject<{
        receipt: z.ZodUUID;
        label: z.ZodEnum<{
            "readiness-timeout": "readiness-timeout";
            "unexpected-order": "unexpected-order";
            undetermined: "undetermined";
        }>;
    }, z.core.$strict>;
    poll: z.ZodObject<{
        required: z.ZodObject<{
            linux: z.ZodInt;
            mac: z.ZodInt;
            win: z.ZodInt;
        }, z.core.$strict>;
        detail: z.ZodBoolean;
        cursor: z.ZodOptional<z.ZodUUID>;
    }, z.core.$strict>;
};
export type Operation = keyof typeof args;
export declare function toolResult(data: Record<string, unknown>): {
    content: {
        type: "text";
        text: string;
    }[];
    structuredContent: Record<string, unknown>;
    isError: boolean;
};
export declare class Session {
    #private;
    readonly metrics: {
        calls: number;
        backendReads: number;
        backendBytes: number;
        modelBytes: number;
        sdkBytes: number;
    };
    constructor(journal: Journal, source: Source, current: () => Grant | null, optimize?: boolean);
    get identities(): boolean;
    active(): boolean;
    close(): void;
    checkAccess(): boolean;
    cursor(detail: boolean): string | undefined;
    onChange(fn: (q: Question[]) => void): void;
    call(name: string, input: unknown, delivery?: string): Record<string, unknown>;
}
