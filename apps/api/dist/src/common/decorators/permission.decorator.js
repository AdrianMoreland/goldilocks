"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequiresAnyPermission = exports.ANY_PERMISSION_KEY = exports.RequiresPermission = exports.PERMISSION_KEY = void 0;
const common_1 = require("@nestjs/common");
exports.PERMISSION_KEY = 'requiredPermission';
const RequiresPermission = (permission) => (0, common_1.SetMetadata)(exports.PERMISSION_KEY, permission);
exports.RequiresPermission = RequiresPermission;
exports.ANY_PERMISSION_KEY = 'requiredAnyPermission';
const RequiresAnyPermission = (...permissions) => (0, common_1.SetMetadata)(exports.ANY_PERMISSION_KEY, permissions);
exports.RequiresAnyPermission = RequiresAnyPermission;
//# sourceMappingURL=permission.decorator.js.map