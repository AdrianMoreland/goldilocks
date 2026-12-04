import type * as runtime from "@prisma/client/runtime/client";
import type * as Prisma from "../internal/prismaNamespace";
export type UserActivityModel = runtime.Types.Result.DefaultSelection<Prisma.$UserActivityPayload>;
export type AggregateUserActivity = {
    _count: UserActivityCountAggregateOutputType | null;
    _avg: UserActivityAvgAggregateOutputType | null;
    _sum: UserActivitySumAggregateOutputType | null;
    _min: UserActivityMinAggregateOutputType | null;
    _max: UserActivityMaxAggregateOutputType | null;
};
export type UserActivityAvgAggregateOutputType = {
    id: number | null;
};
export type UserActivitySumAggregateOutputType = {
    id: bigint | null;
};
export type UserActivityMinAggregateOutputType = {
    id: bigint | null;
    at: Date | null;
    userId: string | null;
    kind: string | null;
    area: string | null;
    action: string | null;
    detail: string | null;
};
export type UserActivityMaxAggregateOutputType = {
    id: bigint | null;
    at: Date | null;
    userId: string | null;
    kind: string | null;
    area: string | null;
    action: string | null;
    detail: string | null;
};
export type UserActivityCountAggregateOutputType = {
    id: number;
    at: number;
    userId: number;
    kind: number;
    area: number;
    action: number;
    detail: number;
    _all: number;
};
export type UserActivityAvgAggregateInputType = {
    id?: true;
};
export type UserActivitySumAggregateInputType = {
    id?: true;
};
export type UserActivityMinAggregateInputType = {
    id?: true;
    at?: true;
    userId?: true;
    kind?: true;
    area?: true;
    action?: true;
    detail?: true;
};
export type UserActivityMaxAggregateInputType = {
    id?: true;
    at?: true;
    userId?: true;
    kind?: true;
    area?: true;
    action?: true;
    detail?: true;
};
export type UserActivityCountAggregateInputType = {
    id?: true;
    at?: true;
    userId?: true;
    kind?: true;
    area?: true;
    action?: true;
    detail?: true;
    _all?: true;
};
export type UserActivityAggregateArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    where?: Prisma.UserActivityWhereInput;
    orderBy?: Prisma.UserActivityOrderByWithRelationInput | Prisma.UserActivityOrderByWithRelationInput[];
    cursor?: Prisma.UserActivityWhereUniqueInput;
    take?: number;
    skip?: number;
    _count?: true | UserActivityCountAggregateInputType;
    _avg?: UserActivityAvgAggregateInputType;
    _sum?: UserActivitySumAggregateInputType;
    _min?: UserActivityMinAggregateInputType;
    _max?: UserActivityMaxAggregateInputType;
};
export type GetUserActivityAggregateType<T extends UserActivityAggregateArgs> = {
    [P in keyof T & keyof AggregateUserActivity]: P extends '_count' | 'count' ? T[P] extends true ? number : Prisma.GetScalarType<T[P], AggregateUserActivity[P]> : Prisma.GetScalarType<T[P], AggregateUserActivity[P]>;
};
export type UserActivityGroupByArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    where?: Prisma.UserActivityWhereInput;
    orderBy?: Prisma.UserActivityOrderByWithAggregationInput | Prisma.UserActivityOrderByWithAggregationInput[];
    by: Prisma.UserActivityScalarFieldEnum[] | Prisma.UserActivityScalarFieldEnum;
    having?: Prisma.UserActivityScalarWhereWithAggregatesInput;
    take?: number;
    skip?: number;
    _count?: UserActivityCountAggregateInputType | true;
    _avg?: UserActivityAvgAggregateInputType;
    _sum?: UserActivitySumAggregateInputType;
    _min?: UserActivityMinAggregateInputType;
    _max?: UserActivityMaxAggregateInputType;
};
export type UserActivityGroupByOutputType = {
    id: bigint;
    at: Date;
    userId: string;
    kind: string;
    area: string;
    action: string | null;
    detail: string | null;
    _count: UserActivityCountAggregateOutputType | null;
    _avg: UserActivityAvgAggregateOutputType | null;
    _sum: UserActivitySumAggregateOutputType | null;
    _min: UserActivityMinAggregateOutputType | null;
    _max: UserActivityMaxAggregateOutputType | null;
};
export type GetUserActivityGroupByPayload<T extends UserActivityGroupByArgs> = Prisma.PrismaPromise<Array<Prisma.PickEnumerable<UserActivityGroupByOutputType, T['by']> & {
    [P in ((keyof T) & (keyof UserActivityGroupByOutputType))]: P extends '_count' ? T[P] extends boolean ? number : Prisma.GetScalarType<T[P], UserActivityGroupByOutputType[P]> : Prisma.GetScalarType<T[P], UserActivityGroupByOutputType[P]>;
}>>;
export type UserActivityWhereInput = {
    AND?: Prisma.UserActivityWhereInput | Prisma.UserActivityWhereInput[];
    OR?: Prisma.UserActivityWhereInput[];
    NOT?: Prisma.UserActivityWhereInput | Prisma.UserActivityWhereInput[];
    id?: Prisma.BigIntFilter<"UserActivity"> | bigint | number;
    at?: Prisma.DateTimeFilter<"UserActivity"> | Date | string;
    userId?: Prisma.StringFilter<"UserActivity"> | string;
    kind?: Prisma.StringFilter<"UserActivity"> | string;
    area?: Prisma.StringFilter<"UserActivity"> | string;
    action?: Prisma.StringNullableFilter<"UserActivity"> | string | null;
    detail?: Prisma.StringNullableFilter<"UserActivity"> | string | null;
    user?: Prisma.XOR<Prisma.UserScalarRelationFilter, Prisma.UserWhereInput>;
};
export type UserActivityOrderByWithRelationInput = {
    id?: Prisma.SortOrder;
    at?: Prisma.SortOrder;
    userId?: Prisma.SortOrder;
    kind?: Prisma.SortOrder;
    area?: Prisma.SortOrder;
    action?: Prisma.SortOrderInput | Prisma.SortOrder;
    detail?: Prisma.SortOrderInput | Prisma.SortOrder;
    user?: Prisma.UserOrderByWithRelationInput;
};
export type UserActivityWhereUniqueInput = Prisma.AtLeast<{
    id?: bigint | number;
    AND?: Prisma.UserActivityWhereInput | Prisma.UserActivityWhereInput[];
    OR?: Prisma.UserActivityWhereInput[];
    NOT?: Prisma.UserActivityWhereInput | Prisma.UserActivityWhereInput[];
    at?: Prisma.DateTimeFilter<"UserActivity"> | Date | string;
    userId?: Prisma.StringFilter<"UserActivity"> | string;
    kind?: Prisma.StringFilter<"UserActivity"> | string;
    area?: Prisma.StringFilter<"UserActivity"> | string;
    action?: Prisma.StringNullableFilter<"UserActivity"> | string | null;
    detail?: Prisma.StringNullableFilter<"UserActivity"> | string | null;
    user?: Prisma.XOR<Prisma.UserScalarRelationFilter, Prisma.UserWhereInput>;
}, "id">;
export type UserActivityOrderByWithAggregationInput = {
    id?: Prisma.SortOrder;
    at?: Prisma.SortOrder;
    userId?: Prisma.SortOrder;
    kind?: Prisma.SortOrder;
    area?: Prisma.SortOrder;
    action?: Prisma.SortOrderInput | Prisma.SortOrder;
    detail?: Prisma.SortOrderInput | Prisma.SortOrder;
    _count?: Prisma.UserActivityCountOrderByAggregateInput;
    _avg?: Prisma.UserActivityAvgOrderByAggregateInput;
    _max?: Prisma.UserActivityMaxOrderByAggregateInput;
    _min?: Prisma.UserActivityMinOrderByAggregateInput;
    _sum?: Prisma.UserActivitySumOrderByAggregateInput;
};
export type UserActivityScalarWhereWithAggregatesInput = {
    AND?: Prisma.UserActivityScalarWhereWithAggregatesInput | Prisma.UserActivityScalarWhereWithAggregatesInput[];
    OR?: Prisma.UserActivityScalarWhereWithAggregatesInput[];
    NOT?: Prisma.UserActivityScalarWhereWithAggregatesInput | Prisma.UserActivityScalarWhereWithAggregatesInput[];
    id?: Prisma.BigIntWithAggregatesFilter<"UserActivity"> | bigint | number;
    at?: Prisma.DateTimeWithAggregatesFilter<"UserActivity"> | Date | string;
    userId?: Prisma.StringWithAggregatesFilter<"UserActivity"> | string;
    kind?: Prisma.StringWithAggregatesFilter<"UserActivity"> | string;
    area?: Prisma.StringWithAggregatesFilter<"UserActivity"> | string;
    action?: Prisma.StringNullableWithAggregatesFilter<"UserActivity"> | string | null;
    detail?: Prisma.StringNullableWithAggregatesFilter<"UserActivity"> | string | null;
};
export type UserActivityCreateInput = {
    id?: bigint | number;
    at?: Date | string;
    kind: string;
    area: string;
    action?: string | null;
    detail?: string | null;
    user: Prisma.UserCreateNestedOneWithoutActivityInput;
};
export type UserActivityUncheckedCreateInput = {
    id?: bigint | number;
    at?: Date | string;
    userId: string;
    kind: string;
    area: string;
    action?: string | null;
    detail?: string | null;
};
export type UserActivityUpdateInput = {
    id?: Prisma.BigIntFieldUpdateOperationsInput | bigint | number;
    at?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    kind?: Prisma.StringFieldUpdateOperationsInput | string;
    area?: Prisma.StringFieldUpdateOperationsInput | string;
    action?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
    detail?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
    user?: Prisma.UserUpdateOneRequiredWithoutActivityNestedInput;
};
export type UserActivityUncheckedUpdateInput = {
    id?: Prisma.BigIntFieldUpdateOperationsInput | bigint | number;
    at?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    userId?: Prisma.StringFieldUpdateOperationsInput | string;
    kind?: Prisma.StringFieldUpdateOperationsInput | string;
    area?: Prisma.StringFieldUpdateOperationsInput | string;
    action?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
    detail?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
};
export type UserActivityCreateManyInput = {
    id?: bigint | number;
    at?: Date | string;
    userId: string;
    kind: string;
    area: string;
    action?: string | null;
    detail?: string | null;
};
export type UserActivityUpdateManyMutationInput = {
    id?: Prisma.BigIntFieldUpdateOperationsInput | bigint | number;
    at?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    kind?: Prisma.StringFieldUpdateOperationsInput | string;
    area?: Prisma.StringFieldUpdateOperationsInput | string;
    action?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
    detail?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
};
export type UserActivityUncheckedUpdateManyInput = {
    id?: Prisma.BigIntFieldUpdateOperationsInput | bigint | number;
    at?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    userId?: Prisma.StringFieldUpdateOperationsInput | string;
    kind?: Prisma.StringFieldUpdateOperationsInput | string;
    area?: Prisma.StringFieldUpdateOperationsInput | string;
    action?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
    detail?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
};
export type UserActivityListRelationFilter = {
    every?: Prisma.UserActivityWhereInput;
    some?: Prisma.UserActivityWhereInput;
    none?: Prisma.UserActivityWhereInput;
};
export type UserActivityOrderByRelationAggregateInput = {
    _count?: Prisma.SortOrder;
};
export type UserActivityCountOrderByAggregateInput = {
    id?: Prisma.SortOrder;
    at?: Prisma.SortOrder;
    userId?: Prisma.SortOrder;
    kind?: Prisma.SortOrder;
    area?: Prisma.SortOrder;
    action?: Prisma.SortOrder;
    detail?: Prisma.SortOrder;
};
export type UserActivityAvgOrderByAggregateInput = {
    id?: Prisma.SortOrder;
};
export type UserActivityMaxOrderByAggregateInput = {
    id?: Prisma.SortOrder;
    at?: Prisma.SortOrder;
    userId?: Prisma.SortOrder;
    kind?: Prisma.SortOrder;
    area?: Prisma.SortOrder;
    action?: Prisma.SortOrder;
    detail?: Prisma.SortOrder;
};
export type UserActivityMinOrderByAggregateInput = {
    id?: Prisma.SortOrder;
    at?: Prisma.SortOrder;
    userId?: Prisma.SortOrder;
    kind?: Prisma.SortOrder;
    area?: Prisma.SortOrder;
    action?: Prisma.SortOrder;
    detail?: Prisma.SortOrder;
};
export type UserActivitySumOrderByAggregateInput = {
    id?: Prisma.SortOrder;
};
export type UserActivityCreateNestedManyWithoutUserInput = {
    create?: Prisma.XOR<Prisma.UserActivityCreateWithoutUserInput, Prisma.UserActivityUncheckedCreateWithoutUserInput> | Prisma.UserActivityCreateWithoutUserInput[] | Prisma.UserActivityUncheckedCreateWithoutUserInput[];
    connectOrCreate?: Prisma.UserActivityCreateOrConnectWithoutUserInput | Prisma.UserActivityCreateOrConnectWithoutUserInput[];
    createMany?: Prisma.UserActivityCreateManyUserInputEnvelope;
    connect?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
};
export type UserActivityUncheckedCreateNestedManyWithoutUserInput = {
    create?: Prisma.XOR<Prisma.UserActivityCreateWithoutUserInput, Prisma.UserActivityUncheckedCreateWithoutUserInput> | Prisma.UserActivityCreateWithoutUserInput[] | Prisma.UserActivityUncheckedCreateWithoutUserInput[];
    connectOrCreate?: Prisma.UserActivityCreateOrConnectWithoutUserInput | Prisma.UserActivityCreateOrConnectWithoutUserInput[];
    createMany?: Prisma.UserActivityCreateManyUserInputEnvelope;
    connect?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
};
export type UserActivityUpdateManyWithoutUserNestedInput = {
    create?: Prisma.XOR<Prisma.UserActivityCreateWithoutUserInput, Prisma.UserActivityUncheckedCreateWithoutUserInput> | Prisma.UserActivityCreateWithoutUserInput[] | Prisma.UserActivityUncheckedCreateWithoutUserInput[];
    connectOrCreate?: Prisma.UserActivityCreateOrConnectWithoutUserInput | Prisma.UserActivityCreateOrConnectWithoutUserInput[];
    upsert?: Prisma.UserActivityUpsertWithWhereUniqueWithoutUserInput | Prisma.UserActivityUpsertWithWhereUniqueWithoutUserInput[];
    createMany?: Prisma.UserActivityCreateManyUserInputEnvelope;
    set?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
    disconnect?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
    delete?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
    connect?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
    update?: Prisma.UserActivityUpdateWithWhereUniqueWithoutUserInput | Prisma.UserActivityUpdateWithWhereUniqueWithoutUserInput[];
    updateMany?: Prisma.UserActivityUpdateManyWithWhereWithoutUserInput | Prisma.UserActivityUpdateManyWithWhereWithoutUserInput[];
    deleteMany?: Prisma.UserActivityScalarWhereInput | Prisma.UserActivityScalarWhereInput[];
};
export type UserActivityUncheckedUpdateManyWithoutUserNestedInput = {
    create?: Prisma.XOR<Prisma.UserActivityCreateWithoutUserInput, Prisma.UserActivityUncheckedCreateWithoutUserInput> | Prisma.UserActivityCreateWithoutUserInput[] | Prisma.UserActivityUncheckedCreateWithoutUserInput[];
    connectOrCreate?: Prisma.UserActivityCreateOrConnectWithoutUserInput | Prisma.UserActivityCreateOrConnectWithoutUserInput[];
    upsert?: Prisma.UserActivityUpsertWithWhereUniqueWithoutUserInput | Prisma.UserActivityUpsertWithWhereUniqueWithoutUserInput[];
    createMany?: Prisma.UserActivityCreateManyUserInputEnvelope;
    set?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
    disconnect?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
    delete?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
    connect?: Prisma.UserActivityWhereUniqueInput | Prisma.UserActivityWhereUniqueInput[];
    update?: Prisma.UserActivityUpdateWithWhereUniqueWithoutUserInput | Prisma.UserActivityUpdateWithWhereUniqueWithoutUserInput[];
    updateMany?: Prisma.UserActivityUpdateManyWithWhereWithoutUserInput | Prisma.UserActivityUpdateManyWithWhereWithoutUserInput[];
    deleteMany?: Prisma.UserActivityScalarWhereInput | Prisma.UserActivityScalarWhereInput[];
};
export type UserActivityCreateWithoutUserInput = {
    id?: bigint | number;
    at?: Date | string;
    kind: string;
    area: string;
    action?: string | null;
    detail?: string | null;
};
export type UserActivityUncheckedCreateWithoutUserInput = {
    id?: bigint | number;
    at?: Date | string;
    kind: string;
    area: string;
    action?: string | null;
    detail?: string | null;
};
export type UserActivityCreateOrConnectWithoutUserInput = {
    where: Prisma.UserActivityWhereUniqueInput;
    create: Prisma.XOR<Prisma.UserActivityCreateWithoutUserInput, Prisma.UserActivityUncheckedCreateWithoutUserInput>;
};
export type UserActivityCreateManyUserInputEnvelope = {
    data: Prisma.UserActivityCreateManyUserInput | Prisma.UserActivityCreateManyUserInput[];
    skipDuplicates?: boolean;
};
export type UserActivityUpsertWithWhereUniqueWithoutUserInput = {
    where: Prisma.UserActivityWhereUniqueInput;
    update: Prisma.XOR<Prisma.UserActivityUpdateWithoutUserInput, Prisma.UserActivityUncheckedUpdateWithoutUserInput>;
    create: Prisma.XOR<Prisma.UserActivityCreateWithoutUserInput, Prisma.UserActivityUncheckedCreateWithoutUserInput>;
};
export type UserActivityUpdateWithWhereUniqueWithoutUserInput = {
    where: Prisma.UserActivityWhereUniqueInput;
    data: Prisma.XOR<Prisma.UserActivityUpdateWithoutUserInput, Prisma.UserActivityUncheckedUpdateWithoutUserInput>;
};
export type UserActivityUpdateManyWithWhereWithoutUserInput = {
    where: Prisma.UserActivityScalarWhereInput;
    data: Prisma.XOR<Prisma.UserActivityUpdateManyMutationInput, Prisma.UserActivityUncheckedUpdateManyWithoutUserInput>;
};
export type UserActivityScalarWhereInput = {
    AND?: Prisma.UserActivityScalarWhereInput | Prisma.UserActivityScalarWhereInput[];
    OR?: Prisma.UserActivityScalarWhereInput[];
    NOT?: Prisma.UserActivityScalarWhereInput | Prisma.UserActivityScalarWhereInput[];
    id?: Prisma.BigIntFilter<"UserActivity"> | bigint | number;
    at?: Prisma.DateTimeFilter<"UserActivity"> | Date | string;
    userId?: Prisma.StringFilter<"UserActivity"> | string;
    kind?: Prisma.StringFilter<"UserActivity"> | string;
    area?: Prisma.StringFilter<"UserActivity"> | string;
    action?: Prisma.StringNullableFilter<"UserActivity"> | string | null;
    detail?: Prisma.StringNullableFilter<"UserActivity"> | string | null;
};
export type UserActivityCreateManyUserInput = {
    id?: bigint | number;
    at?: Date | string;
    kind: string;
    area: string;
    action?: string | null;
    detail?: string | null;
};
export type UserActivityUpdateWithoutUserInput = {
    id?: Prisma.BigIntFieldUpdateOperationsInput | bigint | number;
    at?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    kind?: Prisma.StringFieldUpdateOperationsInput | string;
    area?: Prisma.StringFieldUpdateOperationsInput | string;
    action?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
    detail?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
};
export type UserActivityUncheckedUpdateWithoutUserInput = {
    id?: Prisma.BigIntFieldUpdateOperationsInput | bigint | number;
    at?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    kind?: Prisma.StringFieldUpdateOperationsInput | string;
    area?: Prisma.StringFieldUpdateOperationsInput | string;
    action?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
    detail?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
};
export type UserActivityUncheckedUpdateManyWithoutUserInput = {
    id?: Prisma.BigIntFieldUpdateOperationsInput | bigint | number;
    at?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    kind?: Prisma.StringFieldUpdateOperationsInput | string;
    area?: Prisma.StringFieldUpdateOperationsInput | string;
    action?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
    detail?: Prisma.NullableStringFieldUpdateOperationsInput | string | null;
};
export type UserActivitySelect<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = runtime.Types.Extensions.GetSelect<{
    id?: boolean;
    at?: boolean;
    userId?: boolean;
    kind?: boolean;
    area?: boolean;
    action?: boolean;
    detail?: boolean;
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
}, ExtArgs["result"]["userActivity"]>;
export type UserActivitySelectCreateManyAndReturn<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = runtime.Types.Extensions.GetSelect<{
    id?: boolean;
    at?: boolean;
    userId?: boolean;
    kind?: boolean;
    area?: boolean;
    action?: boolean;
    detail?: boolean;
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
}, ExtArgs["result"]["userActivity"]>;
export type UserActivitySelectUpdateManyAndReturn<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = runtime.Types.Extensions.GetSelect<{
    id?: boolean;
    at?: boolean;
    userId?: boolean;
    kind?: boolean;
    area?: boolean;
    action?: boolean;
    detail?: boolean;
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
}, ExtArgs["result"]["userActivity"]>;
export type UserActivitySelectScalar = {
    id?: boolean;
    at?: boolean;
    userId?: boolean;
    kind?: boolean;
    area?: boolean;
    action?: boolean;
    detail?: boolean;
};
export type UserActivityOmit<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = runtime.Types.Extensions.GetOmit<"id" | "at" | "userId" | "kind" | "area" | "action" | "detail", ExtArgs["result"]["userActivity"]>;
export type UserActivityInclude<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
};
export type UserActivityIncludeCreateManyAndReturn<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
};
export type UserActivityIncludeUpdateManyAndReturn<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
};
export type $UserActivityPayload<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    name: "UserActivity";
    objects: {
        user: Prisma.$UserPayload<ExtArgs>;
    };
    scalars: runtime.Types.Extensions.GetPayloadResult<{
        id: bigint;
        at: Date;
        userId: string;
        kind: string;
        area: string;
        action: string | null;
        detail: string | null;
    }, ExtArgs["result"]["userActivity"]>;
    composites: {};
};
export type UserActivityGetPayload<S extends boolean | null | undefined | UserActivityDefaultArgs> = runtime.Types.Result.GetResult<Prisma.$UserActivityPayload, S>;
export type UserActivityCountArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = Omit<UserActivityFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
    select?: UserActivityCountAggregateInputType | true;
};
export interface UserActivityDelegate<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: {
        types: Prisma.TypeMap<ExtArgs>['model']['UserActivity'];
        meta: {
            name: 'UserActivity';
        };
    };
    findUnique<T extends UserActivityFindUniqueArgs>(args: Prisma.SelectSubset<T, UserActivityFindUniqueArgs<ExtArgs>>): Prisma.Prisma__UserActivityClient<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>;
    findUniqueOrThrow<T extends UserActivityFindUniqueOrThrowArgs>(args: Prisma.SelectSubset<T, UserActivityFindUniqueOrThrowArgs<ExtArgs>>): Prisma.Prisma__UserActivityClient<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    findFirst<T extends UserActivityFindFirstArgs>(args?: Prisma.SelectSubset<T, UserActivityFindFirstArgs<ExtArgs>>): Prisma.Prisma__UserActivityClient<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>;
    findFirstOrThrow<T extends UserActivityFindFirstOrThrowArgs>(args?: Prisma.SelectSubset<T, UserActivityFindFirstOrThrowArgs<ExtArgs>>): Prisma.Prisma__UserActivityClient<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    findMany<T extends UserActivityFindManyArgs>(args?: Prisma.SelectSubset<T, UserActivityFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>;
    create<T extends UserActivityCreateArgs>(args: Prisma.SelectSubset<T, UserActivityCreateArgs<ExtArgs>>): Prisma.Prisma__UserActivityClient<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    createMany<T extends UserActivityCreateManyArgs>(args?: Prisma.SelectSubset<T, UserActivityCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<Prisma.BatchPayload>;
    createManyAndReturn<T extends UserActivityCreateManyAndReturnArgs>(args?: Prisma.SelectSubset<T, UserActivityCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>;
    delete<T extends UserActivityDeleteArgs>(args: Prisma.SelectSubset<T, UserActivityDeleteArgs<ExtArgs>>): Prisma.Prisma__UserActivityClient<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    update<T extends UserActivityUpdateArgs>(args: Prisma.SelectSubset<T, UserActivityUpdateArgs<ExtArgs>>): Prisma.Prisma__UserActivityClient<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    deleteMany<T extends UserActivityDeleteManyArgs>(args?: Prisma.SelectSubset<T, UserActivityDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<Prisma.BatchPayload>;
    updateMany<T extends UserActivityUpdateManyArgs>(args: Prisma.SelectSubset<T, UserActivityUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<Prisma.BatchPayload>;
    updateManyAndReturn<T extends UserActivityUpdateManyAndReturnArgs>(args: Prisma.SelectSubset<T, UserActivityUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>;
    upsert<T extends UserActivityUpsertArgs>(args: Prisma.SelectSubset<T, UserActivityUpsertArgs<ExtArgs>>): Prisma.Prisma__UserActivityClient<runtime.Types.Result.GetResult<Prisma.$UserActivityPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    count<T extends UserActivityCountArgs>(args?: Prisma.Subset<T, UserActivityCountArgs>): Prisma.PrismaPromise<T extends runtime.Types.Utils.Record<'select', any> ? T['select'] extends true ? number : Prisma.GetScalarType<T['select'], UserActivityCountAggregateOutputType> : number>;
    aggregate<T extends UserActivityAggregateArgs>(args: Prisma.Subset<T, UserActivityAggregateArgs>): Prisma.PrismaPromise<GetUserActivityAggregateType<T>>;
    groupBy<T extends UserActivityGroupByArgs, HasSelectOrTake extends Prisma.Or<Prisma.Extends<'skip', Prisma.Keys<T>>, Prisma.Extends<'take', Prisma.Keys<T>>>, OrderByArg extends Prisma.True extends HasSelectOrTake ? {
        orderBy: UserActivityGroupByArgs['orderBy'];
    } : {
        orderBy?: UserActivityGroupByArgs['orderBy'];
    }, OrderFields extends Prisma.ExcludeUnderscoreKeys<Prisma.Keys<Prisma.MaybeTupleToUnion<T['orderBy']>>>, ByFields extends Prisma.MaybeTupleToUnion<T['by']>, ByValid extends Prisma.Has<ByFields, OrderFields>, HavingFields extends Prisma.GetHavingFields<T['having']>, HavingValid extends Prisma.Has<ByFields, HavingFields>, ByEmpty extends T['by'] extends never[] ? Prisma.True : Prisma.False, InputErrors extends ByEmpty extends Prisma.True ? `Error: "by" must not be empty.` : HavingValid extends Prisma.False ? {
        [P in HavingFields]: P extends ByFields ? never : P extends string ? `Error: Field "${P}" used in "having" needs to be provided in "by".` : [
            Error,
            'Field ',
            P,
            ` in "having" needs to be provided in "by"`
        ];
    }[HavingFields] : 'take' extends Prisma.Keys<T> ? 'orderBy' extends Prisma.Keys<T> ? ByValid extends Prisma.True ? {} : {
        [P in OrderFields]: P extends ByFields ? never : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`;
    }[OrderFields] : 'Error: If you provide "take", you also need to provide "orderBy"' : 'skip' extends Prisma.Keys<T> ? 'orderBy' extends Prisma.Keys<T> ? ByValid extends Prisma.True ? {} : {
        [P in OrderFields]: P extends ByFields ? never : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`;
    }[OrderFields] : 'Error: If you provide "skip", you also need to provide "orderBy"' : ByValid extends Prisma.True ? {} : {
        [P in OrderFields]: P extends ByFields ? never : `Error: Field "${P}" in "orderBy" needs to be provided in "by"`;
    }[OrderFields]>(args: Prisma.SubsetIntersection<T, UserActivityGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetUserActivityGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>;
    readonly fields: UserActivityFieldRefs;
}
export interface Prisma__UserActivityClient<T, Null = never, ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise";
    user<T extends Prisma.UserDefaultArgs<ExtArgs> = {}>(args?: Prisma.Subset<T, Prisma.UserDefaultArgs<ExtArgs>>): Prisma.Prisma__UserClient<runtime.Types.Result.GetResult<Prisma.$UserPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | Null, Null, ExtArgs, GlobalOmitOptions>;
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): runtime.Types.Utils.JsPromise<TResult1 | TResult2>;
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): runtime.Types.Utils.JsPromise<T | TResult>;
    finally(onfinally?: (() => void) | undefined | null): runtime.Types.Utils.JsPromise<T>;
}
export interface UserActivityFieldRefs {
    readonly id: Prisma.FieldRef<"UserActivity", 'BigInt'>;
    readonly at: Prisma.FieldRef<"UserActivity", 'DateTime'>;
    readonly userId: Prisma.FieldRef<"UserActivity", 'String'>;
    readonly kind: Prisma.FieldRef<"UserActivity", 'String'>;
    readonly area: Prisma.FieldRef<"UserActivity", 'String'>;
    readonly action: Prisma.FieldRef<"UserActivity", 'String'>;
    readonly detail: Prisma.FieldRef<"UserActivity", 'String'>;
}
export type UserActivityFindUniqueArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    where: Prisma.UserActivityWhereUniqueInput;
};
export type UserActivityFindUniqueOrThrowArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    where: Prisma.UserActivityWhereUniqueInput;
};
export type UserActivityFindFirstArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    where?: Prisma.UserActivityWhereInput;
    orderBy?: Prisma.UserActivityOrderByWithRelationInput | Prisma.UserActivityOrderByWithRelationInput[];
    cursor?: Prisma.UserActivityWhereUniqueInput;
    take?: number;
    skip?: number;
    distinct?: Prisma.UserActivityScalarFieldEnum | Prisma.UserActivityScalarFieldEnum[];
};
export type UserActivityFindFirstOrThrowArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    where?: Prisma.UserActivityWhereInput;
    orderBy?: Prisma.UserActivityOrderByWithRelationInput | Prisma.UserActivityOrderByWithRelationInput[];
    cursor?: Prisma.UserActivityWhereUniqueInput;
    take?: number;
    skip?: number;
    distinct?: Prisma.UserActivityScalarFieldEnum | Prisma.UserActivityScalarFieldEnum[];
};
export type UserActivityFindManyArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    where?: Prisma.UserActivityWhereInput;
    orderBy?: Prisma.UserActivityOrderByWithRelationInput | Prisma.UserActivityOrderByWithRelationInput[];
    cursor?: Prisma.UserActivityWhereUniqueInput;
    take?: number;
    skip?: number;
    distinct?: Prisma.UserActivityScalarFieldEnum | Prisma.UserActivityScalarFieldEnum[];
};
export type UserActivityCreateArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    data: Prisma.XOR<Prisma.UserActivityCreateInput, Prisma.UserActivityUncheckedCreateInput>;
};
export type UserActivityCreateManyArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    data: Prisma.UserActivityCreateManyInput | Prisma.UserActivityCreateManyInput[];
    skipDuplicates?: boolean;
};
export type UserActivityCreateManyAndReturnArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelectCreateManyAndReturn<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    data: Prisma.UserActivityCreateManyInput | Prisma.UserActivityCreateManyInput[];
    skipDuplicates?: boolean;
    include?: Prisma.UserActivityIncludeCreateManyAndReturn<ExtArgs> | null;
};
export type UserActivityUpdateArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    data: Prisma.XOR<Prisma.UserActivityUpdateInput, Prisma.UserActivityUncheckedUpdateInput>;
    where: Prisma.UserActivityWhereUniqueInput;
};
export type UserActivityUpdateManyArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    data: Prisma.XOR<Prisma.UserActivityUpdateManyMutationInput, Prisma.UserActivityUncheckedUpdateManyInput>;
    where?: Prisma.UserActivityWhereInput;
    limit?: number;
};
export type UserActivityUpdateManyAndReturnArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelectUpdateManyAndReturn<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    data: Prisma.XOR<Prisma.UserActivityUpdateManyMutationInput, Prisma.UserActivityUncheckedUpdateManyInput>;
    where?: Prisma.UserActivityWhereInput;
    limit?: number;
    include?: Prisma.UserActivityIncludeUpdateManyAndReturn<ExtArgs> | null;
};
export type UserActivityUpsertArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    where: Prisma.UserActivityWhereUniqueInput;
    create: Prisma.XOR<Prisma.UserActivityCreateInput, Prisma.UserActivityUncheckedCreateInput>;
    update: Prisma.XOR<Prisma.UserActivityUpdateInput, Prisma.UserActivityUncheckedUpdateInput>;
};
export type UserActivityDeleteArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
    where: Prisma.UserActivityWhereUniqueInput;
};
export type UserActivityDeleteManyArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    where?: Prisma.UserActivityWhereInput;
    limit?: number;
};
export type UserActivityDefaultArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActivitySelect<ExtArgs> | null;
    omit?: Prisma.UserActivityOmit<ExtArgs> | null;
    include?: Prisma.UserActivityInclude<ExtArgs> | null;
};
//# sourceMappingURL=UserActivity.d.ts.map