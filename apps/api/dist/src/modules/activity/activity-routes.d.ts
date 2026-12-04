import type { ActivityArea } from '@goldilocks/shared-types';
export interface RouteAction {
    area: ActivityArea;
    action: string;
}
export declare function actionForRoute(method: string, route: string): RouteAction | null;
export declare function detailFromParams(params: Record<string, string | string[]> | undefined): string | undefined;
//# sourceMappingURL=activity-routes.d.ts.map