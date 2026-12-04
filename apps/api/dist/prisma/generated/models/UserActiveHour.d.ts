import type * as runtime from "@prisma/client/runtime/client";
import type * as Prisma from "../internal/prismaNamespace";
export type UserActiveHourModel = runtime.Types.Result.DefaultSelection<Prisma.$UserActiveHourPayload>;
export type AggregateUserActiveHour = {
    _count: UserActiveHourCountAggregateOutputType | null;
    _avg: UserActiveHourAvgAggregateOutputType | null;
    _sum: UserActiveHourSumAggregateOutputType | null;
    _min: UserActiveHourMinAggregateOutputType | null;
    _max: UserActiveHourMaxAggregateOutputType | null;
};
export type UserActiveHourAvgAggregateOutputType = {
    seconds: number | null;
};
export type UserActiveHourSumAggregateOutputType = {
    seconds: number | null;
};
export type UserActiveHourMinAggregateOutputType = {
    userId: string | null;
    hour: Date | null;
    seconds: number | null;
};
export type UserActiveHourMaxAggregateOutputType = {
    userId: string | null;
    hour: Date | null;
    seconds: number | null;
};
export type UserActiveHourCountAggregateOutputType = {
    userId: number;
    hour: number;
    seconds: number;
    _all: number;
};
export type UserActiveHourAvgAggregateInputType = {
    seconds?: true;
};
export type UserActiveHourSumAggregateInputType = {
    seconds?: true;
};
export type UserActiveHourMinAggregateInputType = {
    userId?: true;
    hour?: true;
    seconds?: true;
};
export type UserActiveHourMaxAggregateInputType = {
    userId?: true;
    hour?: true;
    seconds?: true;
};
export type UserActiveHourCountAggregateInputType = {
    userId?: true;
    hour?: true;
    seconds?: true;
    _all?: true;
};
export type UserActiveHourAggregateArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    where?: Prisma.UserActiveHourWhereInput;
    orderBy?: Prisma.UserActiveHourOrderByWithRelationInput | Prisma.UserActiveHourOrderByWithRelationInput[];
    cursor?: Prisma.UserActiveHourWhereUniqueInput;
    take?: number;
    skip?: number;
    _count?: true | UserActiveHourCountAggregateInputType;
    _avg?: UserActiveHourAvgAggregateInputType;
    _sum?: UserActiveHourSumAggregateInputType;
    _min?: UserActiveHourMinAggregateInputType;
    _max?: UserActiveHourMaxAggregateInputType;
};
export type GetUserActiveHourAggregateType<T extends UserActiveHourAggregateArgs> = {
    [P in keyof T & keyof AggregateUserActiveHour]: P extends '_count' | 'count' ? T[P] extends true ? number : Prisma.GetScalarType<T[P], AggregateUserActiveHour[P]> : Prisma.GetScalarType<T[P], AggregateUserActiveHour[P]>;
};
export type UserActiveHourGroupByArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    where?: Prisma.UserActiveHourWhereInput;
    orderBy?: Prisma.UserActiveHourOrderByWithAggregationInput | Prisma.UserActiveHourOrderByWithAggregationInput[];
    by: Prisma.UserActiveHourScalarFieldEnum[] | Prisma.UserActiveHourScalarFieldEnum;
    having?: Prisma.UserActiveHourScalarWhereWithAggregatesInput;
    take?: number;
    skip?: number;
    _count?: UserActiveHourCountAggregateInputType | true;
    _avg?: UserActiveHourAvgAggregateInputType;
    _sum?: UserActiveHourSumAggregateInputType;
    _min?: UserActiveHourMinAggregateInputType;
    _max?: UserActiveHourMaxAggregateInputType;
};
export type UserActiveHourGroupByOutputType = {
    userId: string;
    hour: Date;
    seconds: number;
    _count: UserActiveHourCountAggregateOutputType | null;
    _avg: UserActiveHourAvgAggregateOutputType | null;
    _sum: UserActiveHourSumAggregateOutputType | null;
    _min: UserActiveHourMinAggregateOutputType | null;
    _max: UserActiveHourMaxAggregateOutputType | null;
};
export type GetUserActiveHourGroupByPayload<T extends UserActiveHourGroupByArgs> = Prisma.PrismaPromise<Array<Prisma.PickEnumerable<UserActiveHourGroupByOutputType, T['by']> & {
    [P in ((keyof T) & (keyof UserActiveHourGroupByOutputType))]: P extends '_count' ? T[P] extends boolean ? number : Prisma.GetScalarType<T[P], UserActiveHourGroupByOutputType[P]> : Prisma.GetScalarType<T[P], UserActiveHourGroupByOutputType[P]>;
}>>;
export type UserActiveHourWhereInput = {
    AND?: Prisma.UserActiveHourWhereInput | Prisma.UserActiveHourWhereInput[];
    OR?: Prisma.UserActiveHourWhereInput[];
    NOT?: Prisma.UserActiveHourWhereInput | Prisma.UserActiveHourWhereInput[];
    userId?: Prisma.StringFilter<"UserActiveHour"> | string;
    hour?: Prisma.DateTimeFilter<"UserActiveHour"> | Date | string;
    seconds?: Prisma.IntFilter<"UserActiveHour"> | number;
    user?: Prisma.XOR<Prisma.UserScalarRelationFilter, Prisma.UserWhereInput>;
};
export type UserActiveHourOrderByWithRelationInput = {
    userId?: Prisma.SortOrder;
    hour?: Prisma.SortOrder;
    seconds?: Prisma.SortOrder;
    user?: Prisma.UserOrderByWithRelationInput;
};
export type UserActiveHourWhereUniqueInput = Prisma.AtLeast<{
    userId_hour?: Prisma.UserActiveHourUserIdHourCompoundUniqueInput;
    AND?: Prisma.UserActiveHourWhereInput | Prisma.UserActiveHourWhereInput[];
    OR?: Prisma.UserActiveHourWhereInput[];
    NOT?: Prisma.UserActiveHourWhereInput | Prisma.UserActiveHourWhereInput[];
    userId?: Prisma.StringFilter<"UserActiveHour"> | string;
    hour?: Prisma.DateTimeFilter<"UserActiveHour"> | Date | string;
    seconds?: Prisma.IntFilter<"UserActiveHour"> | number;
    user?: Prisma.XOR<Prisma.UserScalarRelationFilter, Prisma.UserWhereInput>;
}, "userId_hour">;
export type UserActiveHourOrderByWithAggregationInput = {
    userId?: Prisma.SortOrder;
    hour?: Prisma.SortOrder;
    seconds?: Prisma.SortOrder;
    _count?: Prisma.UserActiveHourCountOrderByAggregateInput;
    _avg?: Prisma.UserActiveHourAvgOrderByAggregateInput;
    _max?: Prisma.UserActiveHourMaxOrderByAggregateInput;
    _min?: Prisma.UserActiveHourMinOrderByAggregateInput;
    _sum?: Prisma.UserActiveHourSumOrderByAggregateInput;
};
export type UserActiveHourScalarWhereWithAggregatesInput = {
    AND?: Prisma.UserActiveHourScalarWhereWithAggregatesInput | Prisma.UserActiveHourScalarWhereWithAggregatesInput[];
    OR?: Prisma.UserActiveHourScalarWhereWithAggregatesInput[];
    NOT?: Prisma.UserActiveHourScalarWhereWithAggregatesInput | Prisma.UserActiveHourScalarWhereWithAggregatesInput[];
    userId?: Prisma.StringWithAggregatesFilter<"UserActiveHour"> | string;
    hour?: Prisma.DateTimeWithAggregatesFilter<"UserActiveHour"> | Date | string;
    seconds?: Prisma.IntWithAggregatesFilter<"UserActiveHour"> | number;
};
export type UserActiveHourCreateInput = {
    hour: Date | string;
    seconds?: number;
    user: Prisma.UserCreateNestedOneWithoutActiveHoursInput;
};
export type UserActiveHourUncheckedCreateInput = {
    userId: string;
    hour: Date | string;
    seconds?: number;
};
export type UserActiveHourUpdateInput = {
    hour?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    seconds?: Prisma.IntFieldUpdateOperationsInput | number;
    user?: Prisma.UserUpdateOneRequiredWithoutActiveHoursNestedInput;
};
export type UserActiveHourUncheckedUpdateInput = {
    userId?: Prisma.StringFieldUpdateOperationsInput | string;
    hour?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    seconds?: Prisma.IntFieldUpdateOperationsInput | number;
};
export type UserActiveHourCreateManyInput = {
    userId: string;
    hour: Date | string;
    seconds?: number;
};
export type UserActiveHourUpdateManyMutationInput = {
    hour?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    seconds?: Prisma.IntFieldUpdateOperationsInput | number;
};
export type UserActiveHourUncheckedUpdateManyInput = {
    userId?: Prisma.StringFieldUpdateOperationsInput | string;
    hour?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    seconds?: Prisma.IntFieldUpdateOperationsInput | number;
};
export type UserActiveHourListRelationFilter = {
    every?: Prisma.UserActiveHourWhereInput;
    some?: Prisma.UserActiveHourWhereInput;
    none?: Prisma.UserActiveHourWhereInput;
};
export type UserActiveHourOrderByRelationAggregateInput = {
    _count?: Prisma.SortOrder;
};
export type UserActiveHourUserIdHourCompoundUniqueInput = {
    userId: string;
    hour: Date | string;
};
export type UserActiveHourCountOrderByAggregateInput = {
    userId?: Prisma.SortOrder;
    hour?: Prisma.SortOrder;
    seconds?: Prisma.SortOrder;
};
export type UserActiveHourAvgOrderByAggregateInput = {
    seconds?: Prisma.SortOrder;
};
export type UserActiveHourMaxOrderByAggregateInput = {
    userId?: Prisma.SortOrder;
    hour?: Prisma.SortOrder;
    seconds?: Prisma.SortOrder;
};
export type UserActiveHourMinOrderByAggregateInput = {
    userId?: Prisma.SortOrder;
    hour?: Prisma.SortOrder;
    seconds?: Prisma.SortOrder;
};
export type UserActiveHourSumOrderByAggregateInput = {
    seconds?: Prisma.SortOrder;
};
export type UserActiveHourCreateNestedManyWithoutUserInput = {
    create?: Prisma.XOR<Prisma.UserActiveHourCreateWithoutUserInput, Prisma.UserActiveHourUncheckedCreateWithoutUserInput> | Prisma.UserActiveHourCreateWithoutUserInput[] | Prisma.UserActiveHourUncheckedCreateWithoutUserInput[];
    connectOrCreate?: Prisma.UserActiveHourCreateOrConnectWithoutUserInput | Prisma.UserActiveHourCreateOrConnectWithoutUserInput[];
    createMany?: Prisma.UserActiveHourCreateManyUserInputEnvelope;
    connect?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
};
export type UserActiveHourUncheckedCreateNestedManyWithoutUserInput = {
    create?: Prisma.XOR<Prisma.UserActiveHourCreateWithoutUserInput, Prisma.UserActiveHourUncheckedCreateWithoutUserInput> | Prisma.UserActiveHourCreateWithoutUserInput[] | Prisma.UserActiveHourUncheckedCreateWithoutUserInput[];
    connectOrCreate?: Prisma.UserActiveHourCreateOrConnectWithoutUserInput | Prisma.UserActiveHourCreateOrConnectWithoutUserInput[];
    createMany?: Prisma.UserActiveHourCreateManyUserInputEnvelope;
    connect?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
};
export type UserActiveHourUpdateManyWithoutUserNestedInput = {
    create?: Prisma.XOR<Prisma.UserActiveHourCreateWithoutUserInput, Prisma.UserActiveHourUncheckedCreateWithoutUserInput> | Prisma.UserActiveHourCreateWithoutUserInput[] | Prisma.UserActiveHourUncheckedCreateWithoutUserInput[];
    connectOrCreate?: Prisma.UserActiveHourCreateOrConnectWithoutUserInput | Prisma.UserActiveHourCreateOrConnectWithoutUserInput[];
    upsert?: Prisma.UserActiveHourUpsertWithWhereUniqueWithoutUserInput | Prisma.UserActiveHourUpsertWithWhereUniqueWithoutUserInput[];
    createMany?: Prisma.UserActiveHourCreateManyUserInputEnvelope;
    set?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
    disconnect?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
    delete?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
    connect?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
    update?: Prisma.UserActiveHourUpdateWithWhereUniqueWithoutUserInput | Prisma.UserActiveHourUpdateWithWhereUniqueWithoutUserInput[];
    updateMany?: Prisma.UserActiveHourUpdateManyWithWhereWithoutUserInput | Prisma.UserActiveHourUpdateManyWithWhereWithoutUserInput[];
    deleteMany?: Prisma.UserActiveHourScalarWhereInput | Prisma.UserActiveHourScalarWhereInput[];
};
export type UserActiveHourUncheckedUpdateManyWithoutUserNestedInput = {
    create?: Prisma.XOR<Prisma.UserActiveHourCreateWithoutUserInput, Prisma.UserActiveHourUncheckedCreateWithoutUserInput> | Prisma.UserActiveHourCreateWithoutUserInput[] | Prisma.UserActiveHourUncheckedCreateWithoutUserInput[];
    connectOrCreate?: Prisma.UserActiveHourCreateOrConnectWithoutUserInput | Prisma.UserActiveHourCreateOrConnectWithoutUserInput[];
    upsert?: Prisma.UserActiveHourUpsertWithWhereUniqueWithoutUserInput | Prisma.UserActiveHourUpsertWithWhereUniqueWithoutUserInput[];
    createMany?: Prisma.UserActiveHourCreateManyUserInputEnvelope;
    set?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
    disconnect?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
    delete?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
    connect?: Prisma.UserActiveHourWhereUniqueInput | Prisma.UserActiveHourWhereUniqueInput[];
    update?: Prisma.UserActiveHourUpdateWithWhereUniqueWithoutUserInput | Prisma.UserActiveHourUpdateWithWhereUniqueWithoutUserInput[];
    updateMany?: Prisma.UserActiveHourUpdateManyWithWhereWithoutUserInput | Prisma.UserActiveHourUpdateManyWithWhereWithoutUserInput[];
    deleteMany?: Prisma.UserActiveHourScalarWhereInput | Prisma.UserActiveHourScalarWhereInput[];
};
export type UserActiveHourCreateWithoutUserInput = {
    hour: Date | string;
    seconds?: number;
};
export type UserActiveHourUncheckedCreateWithoutUserInput = {
    hour: Date | string;
    seconds?: number;
};
export type UserActiveHourCreateOrConnectWithoutUserInput = {
    where: Prisma.UserActiveHourWhereUniqueInput;
    create: Prisma.XOR<Prisma.UserActiveHourCreateWithoutUserInput, Prisma.UserActiveHourUncheckedCreateWithoutUserInput>;
};
export type UserActiveHourCreateManyUserInputEnvelope = {
    data: Prisma.UserActiveHourCreateManyUserInput | Prisma.UserActiveHourCreateManyUserInput[];
    skipDuplicates?: boolean;
};
export type UserActiveHourUpsertWithWhereUniqueWithoutUserInput = {
    where: Prisma.UserActiveHourWhereUniqueInput;
    update: Prisma.XOR<Prisma.UserActiveHourUpdateWithoutUserInput, Prisma.UserActiveHourUncheckedUpdateWithoutUserInput>;
    create: Prisma.XOR<Prisma.UserActiveHourCreateWithoutUserInput, Prisma.UserActiveHourUncheckedCreateWithoutUserInput>;
};
export type UserActiveHourUpdateWithWhereUniqueWithoutUserInput = {
    where: Prisma.UserActiveHourWhereUniqueInput;
    data: Prisma.XOR<Prisma.UserActiveHourUpdateWithoutUserInput, Prisma.UserActiveHourUncheckedUpdateWithoutUserInput>;
};
export type UserActiveHourUpdateManyWithWhereWithoutUserInput = {
    where: Prisma.UserActiveHourScalarWhereInput;
    data: Prisma.XOR<Prisma.UserActiveHourUpdateManyMutationInput, Prisma.UserActiveHourUncheckedUpdateManyWithoutUserInput>;
};
export type UserActiveHourScalarWhereInput = {
    AND?: Prisma.UserActiveHourScalarWhereInput | Prisma.UserActiveHourScalarWhereInput[];
    OR?: Prisma.UserActiveHourScalarWhereInput[];
    NOT?: Prisma.UserActiveHourScalarWhereInput | Prisma.UserActiveHourScalarWhereInput[];
    userId?: Prisma.StringFilter<"UserActiveHour"> | string;
    hour?: Prisma.DateTimeFilter<"UserActiveHour"> | Date | string;
    seconds?: Prisma.IntFilter<"UserActiveHour"> | number;
};
export type UserActiveHourCreateManyUserInput = {
    hour: Date | string;
    seconds?: number;
};
export type UserActiveHourUpdateWithoutUserInput = {
    hour?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    seconds?: Prisma.IntFieldUpdateOperationsInput | number;
};
export type UserActiveHourUncheckedUpdateWithoutUserInput = {
    hour?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    seconds?: Prisma.IntFieldUpdateOperationsInput | number;
};
export type UserActiveHourUncheckedUpdateManyWithoutUserInput = {
    hour?: Prisma.DateTimeFieldUpdateOperationsInput | Date | string;
    seconds?: Prisma.IntFieldUpdateOperationsInput | number;
};
export type UserActiveHourSelect<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = runtime.Types.Extensions.GetSelect<{
    userId?: boolean;
    hour?: boolean;
    seconds?: boolean;
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
}, ExtArgs["result"]["userActiveHour"]>;
export type UserActiveHourSelectCreateManyAndReturn<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = runtime.Types.Extensions.GetSelect<{
    userId?: boolean;
    hour?: boolean;
    seconds?: boolean;
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
}, ExtArgs["result"]["userActiveHour"]>;
export type UserActiveHourSelectUpdateManyAndReturn<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = runtime.Types.Extensions.GetSelect<{
    userId?: boolean;
    hour?: boolean;
    seconds?: boolean;
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
}, ExtArgs["result"]["userActiveHour"]>;
export type UserActiveHourSelectScalar = {
    userId?: boolean;
    hour?: boolean;
    seconds?: boolean;
};
export type UserActiveHourOmit<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = runtime.Types.Extensions.GetOmit<"userId" | "hour" | "seconds", ExtArgs["result"]["userActiveHour"]>;
export type UserActiveHourInclude<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
};
export type UserActiveHourIncludeCreateManyAndReturn<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
};
export type UserActiveHourIncludeUpdateManyAndReturn<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    user?: boolean | Prisma.UserDefaultArgs<ExtArgs>;
};
export type $UserActiveHourPayload<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    name: "UserActiveHour";
    objects: {
        user: Prisma.$UserPayload<ExtArgs>;
    };
    scalars: runtime.Types.Extensions.GetPayloadResult<{
        userId: string;
        hour: Date;
        seconds: number;
    }, ExtArgs["result"]["userActiveHour"]>;
    composites: {};
};
export type UserActiveHourGetPayload<S extends boolean | null | undefined | UserActiveHourDefaultArgs> = runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload, S>;
export type UserActiveHourCountArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = Omit<UserActiveHourFindManyArgs, 'select' | 'include' | 'distinct' | 'omit'> & {
    select?: UserActiveHourCountAggregateInputType | true;
};
export interface UserActiveHourDelegate<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs, GlobalOmitOptions = {}> {
    [K: symbol]: {
        types: Prisma.TypeMap<ExtArgs>['model']['UserActiveHour'];
        meta: {
            name: 'UserActiveHour';
        };
    };
    findUnique<T extends UserActiveHourFindUniqueArgs>(args: Prisma.SelectSubset<T, UserActiveHourFindUniqueArgs<ExtArgs>>): Prisma.Prisma__UserActiveHourClient<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "findUnique", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>;
    findUniqueOrThrow<T extends UserActiveHourFindUniqueOrThrowArgs>(args: Prisma.SelectSubset<T, UserActiveHourFindUniqueOrThrowArgs<ExtArgs>>): Prisma.Prisma__UserActiveHourClient<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    findFirst<T extends UserActiveHourFindFirstArgs>(args?: Prisma.SelectSubset<T, UserActiveHourFindFirstArgs<ExtArgs>>): Prisma.Prisma__UserActiveHourClient<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "findFirst", GlobalOmitOptions> | null, null, ExtArgs, GlobalOmitOptions>;
    findFirstOrThrow<T extends UserActiveHourFindFirstOrThrowArgs>(args?: Prisma.SelectSubset<T, UserActiveHourFindFirstOrThrowArgs<ExtArgs>>): Prisma.Prisma__UserActiveHourClient<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "findFirstOrThrow", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    findMany<T extends UserActiveHourFindManyArgs>(args?: Prisma.SelectSubset<T, UserActiveHourFindManyArgs<ExtArgs>>): Prisma.PrismaPromise<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "findMany", GlobalOmitOptions>>;
    create<T extends UserActiveHourCreateArgs>(args: Prisma.SelectSubset<T, UserActiveHourCreateArgs<ExtArgs>>): Prisma.Prisma__UserActiveHourClient<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "create", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    createMany<T extends UserActiveHourCreateManyArgs>(args?: Prisma.SelectSubset<T, UserActiveHourCreateManyArgs<ExtArgs>>): Prisma.PrismaPromise<Prisma.BatchPayload>;
    createManyAndReturn<T extends UserActiveHourCreateManyAndReturnArgs>(args?: Prisma.SelectSubset<T, UserActiveHourCreateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "createManyAndReturn", GlobalOmitOptions>>;
    delete<T extends UserActiveHourDeleteArgs>(args: Prisma.SelectSubset<T, UserActiveHourDeleteArgs<ExtArgs>>): Prisma.Prisma__UserActiveHourClient<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "delete", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    update<T extends UserActiveHourUpdateArgs>(args: Prisma.SelectSubset<T, UserActiveHourUpdateArgs<ExtArgs>>): Prisma.Prisma__UserActiveHourClient<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "update", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    deleteMany<T extends UserActiveHourDeleteManyArgs>(args?: Prisma.SelectSubset<T, UserActiveHourDeleteManyArgs<ExtArgs>>): Prisma.PrismaPromise<Prisma.BatchPayload>;
    updateMany<T extends UserActiveHourUpdateManyArgs>(args: Prisma.SelectSubset<T, UserActiveHourUpdateManyArgs<ExtArgs>>): Prisma.PrismaPromise<Prisma.BatchPayload>;
    updateManyAndReturn<T extends UserActiveHourUpdateManyAndReturnArgs>(args: Prisma.SelectSubset<T, UserActiveHourUpdateManyAndReturnArgs<ExtArgs>>): Prisma.PrismaPromise<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "updateManyAndReturn", GlobalOmitOptions>>;
    upsert<T extends UserActiveHourUpsertArgs>(args: Prisma.SelectSubset<T, UserActiveHourUpsertArgs<ExtArgs>>): Prisma.Prisma__UserActiveHourClient<runtime.Types.Result.GetResult<Prisma.$UserActiveHourPayload<ExtArgs>, T, "upsert", GlobalOmitOptions>, never, ExtArgs, GlobalOmitOptions>;
    count<T extends UserActiveHourCountArgs>(args?: Prisma.Subset<T, UserActiveHourCountArgs>): Prisma.PrismaPromise<T extends runtime.Types.Utils.Record<'select', any> ? T['select'] extends true ? number : Prisma.GetScalarType<T['select'], UserActiveHourCountAggregateOutputType> : number>;
    aggregate<T extends UserActiveHourAggregateArgs>(args: Prisma.Subset<T, UserActiveHourAggregateArgs>): Prisma.PrismaPromise<GetUserActiveHourAggregateType<T>>;
    groupBy<T extends UserActiveHourGroupByArgs, HasSelectOrTake extends Prisma.Or<Prisma.Extends<'skip', Prisma.Keys<T>>, Prisma.Extends<'take', Prisma.Keys<T>>>, OrderByArg extends Prisma.True extends HasSelectOrTake ? {
        orderBy: UserActiveHourGroupByArgs['orderBy'];
    } : {
        orderBy?: UserActiveHourGroupByArgs['orderBy'];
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
    }[OrderFields]>(args: Prisma.SubsetIntersection<T, UserActiveHourGroupByArgs, OrderByArg> & InputErrors): {} extends InputErrors ? GetUserActiveHourGroupByPayload<T> : Prisma.PrismaPromise<InputErrors>;
    readonly fields: UserActiveHourFieldRefs;
}
export interface Prisma__UserActiveHourClient<T, Null = never, ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs, GlobalOmitOptions = {}> extends Prisma.PrismaPromise<T> {
    readonly [Symbol.toStringTag]: "PrismaPromise";
    user<T extends Prisma.UserDefaultArgs<ExtArgs> = {}>(args?: Prisma.Subset<T, Prisma.UserDefaultArgs<ExtArgs>>): Prisma.Prisma__UserClient<runtime.Types.Result.GetResult<Prisma.$UserPayload<ExtArgs>, T, "findUniqueOrThrow", GlobalOmitOptions> | Null, Null, ExtArgs, GlobalOmitOptions>;
    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): runtime.Types.Utils.JsPromise<TResult1 | TResult2>;
    catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): runtime.Types.Utils.JsPromise<T | TResult>;
    finally(onfinally?: (() => void) | undefined | null): runtime.Types.Utils.JsPromise<T>;
}
export interface UserActiveHourFieldRefs {
    readonly userId: Prisma.FieldRef<"UserActiveHour", 'String'>;
    readonly hour: Prisma.FieldRef<"UserActiveHour", 'DateTime'>;
    readonly seconds: Prisma.FieldRef<"UserActiveHour", 'Int'>;
}
export type UserActiveHourFindUniqueArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    where: Prisma.UserActiveHourWhereUniqueInput;
};
export type UserActiveHourFindUniqueOrThrowArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    where: Prisma.UserActiveHourWhereUniqueInput;
};
export type UserActiveHourFindFirstArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    where?: Prisma.UserActiveHourWhereInput;
    orderBy?: Prisma.UserActiveHourOrderByWithRelationInput | Prisma.UserActiveHourOrderByWithRelationInput[];
    cursor?: Prisma.UserActiveHourWhereUniqueInput;
    take?: number;
    skip?: number;
    distinct?: Prisma.UserActiveHourScalarFieldEnum | Prisma.UserActiveHourScalarFieldEnum[];
};
export type UserActiveHourFindFirstOrThrowArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    where?: Prisma.UserActiveHourWhereInput;
    orderBy?: Prisma.UserActiveHourOrderByWithRelationInput | Prisma.UserActiveHourOrderByWithRelationInput[];
    cursor?: Prisma.UserActiveHourWhereUniqueInput;
    take?: number;
    skip?: number;
    distinct?: Prisma.UserActiveHourScalarFieldEnum | Prisma.UserActiveHourScalarFieldEnum[];
};
export type UserActiveHourFindManyArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    where?: Prisma.UserActiveHourWhereInput;
    orderBy?: Prisma.UserActiveHourOrderByWithRelationInput | Prisma.UserActiveHourOrderByWithRelationInput[];
    cursor?: Prisma.UserActiveHourWhereUniqueInput;
    take?: number;
    skip?: number;
    distinct?: Prisma.UserActiveHourScalarFieldEnum | Prisma.UserActiveHourScalarFieldEnum[];
};
export type UserActiveHourCreateArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    data: Prisma.XOR<Prisma.UserActiveHourCreateInput, Prisma.UserActiveHourUncheckedCreateInput>;
};
export type UserActiveHourCreateManyArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    data: Prisma.UserActiveHourCreateManyInput | Prisma.UserActiveHourCreateManyInput[];
    skipDuplicates?: boolean;
};
export type UserActiveHourCreateManyAndReturnArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelectCreateManyAndReturn<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    data: Prisma.UserActiveHourCreateManyInput | Prisma.UserActiveHourCreateManyInput[];
    skipDuplicates?: boolean;
    include?: Prisma.UserActiveHourIncludeCreateManyAndReturn<ExtArgs> | null;
};
export type UserActiveHourUpdateArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    data: Prisma.XOR<Prisma.UserActiveHourUpdateInput, Prisma.UserActiveHourUncheckedUpdateInput>;
    where: Prisma.UserActiveHourWhereUniqueInput;
};
export type UserActiveHourUpdateManyArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    data: Prisma.XOR<Prisma.UserActiveHourUpdateManyMutationInput, Prisma.UserActiveHourUncheckedUpdateManyInput>;
    where?: Prisma.UserActiveHourWhereInput;
    limit?: number;
};
export type UserActiveHourUpdateManyAndReturnArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelectUpdateManyAndReturn<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    data: Prisma.XOR<Prisma.UserActiveHourUpdateManyMutationInput, Prisma.UserActiveHourUncheckedUpdateManyInput>;
    where?: Prisma.UserActiveHourWhereInput;
    limit?: number;
    include?: Prisma.UserActiveHourIncludeUpdateManyAndReturn<ExtArgs> | null;
};
export type UserActiveHourUpsertArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    where: Prisma.UserActiveHourWhereUniqueInput;
    create: Prisma.XOR<Prisma.UserActiveHourCreateInput, Prisma.UserActiveHourUncheckedCreateInput>;
    update: Prisma.XOR<Prisma.UserActiveHourUpdateInput, Prisma.UserActiveHourUncheckedUpdateInput>;
};
export type UserActiveHourDeleteArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
    where: Prisma.UserActiveHourWhereUniqueInput;
};
export type UserActiveHourDeleteManyArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    where?: Prisma.UserActiveHourWhereInput;
    limit?: number;
};
export type UserActiveHourDefaultArgs<ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = {
    select?: Prisma.UserActiveHourSelect<ExtArgs> | null;
    omit?: Prisma.UserActiveHourOmit<ExtArgs> | null;
    include?: Prisma.UserActiveHourInclude<ExtArgs> | null;
};
//# sourceMappingURL=UserActiveHour.d.ts.map