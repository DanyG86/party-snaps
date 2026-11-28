import type { ParamMatcher } from '@sveltejs/kit';
import { SLUG_RE } from '$lib/slug';

export const match: ParamMatcher = (param) => SLUG_RE.test(param);
