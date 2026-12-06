import { SetMetadata } from '@nestjs/common';

export const MODULE_KEY = 'required_module_code';
export const RequireModule = (code: string) => SetMetadata(MODULE_KEY, code);
