import { type Scope, type Answer, type Binding } from "@fjell/read-provider";
import { type Row, type Grant, type Question } from "./provider.js";
export declare function scopeOf(g: Grant): Scope;
/** Independent exact-cut oracle over the reduced frontier. Only the latest
 * revision survives. Do not substitute a minimum-cut answer for history. */
export declare function reference(rows: Row[], q: Question): Answer;
/** The host has already authorized every stored row. Recheck on every
 * page. One bounded provider per call avoids sharing a grant or cursor. */
export declare function exact(g: Grant, rows: Row[], q: Question, authorize: () => boolean, optimize?: boolean): {
    binding: Binding;
    answer: Answer;
};
