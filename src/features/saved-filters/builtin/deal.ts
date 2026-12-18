import { BUILTIN_FILTER_IDS as ID } from "@/constants/builtinFilters";
import { CURRENT_USER_FILTER_VALUE as ME } from "@/constants/currentUser";
import type { FilterDefinition } from "../schemas";
import type { BuiltinFilter } from "./types";

type Condition = FilterDefinition["conditions"][number];

const MINE: Condition = { field: "ownerId", op: "eq", value: ME };
const OPEN: Condition = { field: "status", op: "eq", value: "open" };

function deal(
  id: string,
  name: string,
  definition: Omit<FilterDefinition, "combinator">,
): BuiltinFilter<FilterDefinition> {
  return { id, name, targetEntity: "deal", definition: { combinator: "and", ...definition } };
}

export const DEAL_BUILTIN_FILTERS: Array<BuiltinFilter<FilterDefinition>> = [
  deal(ID.dealMyOpen, "Meus negócios abertos", { conditions: [MINE, OPEN] }),
  deal(ID.dealMyNoNextActivity, "Meus negócios sem próxima atividade", {
    conditions: [MINE, OPEN, { field: "nextActivityAt", op: "isEmpty" }],
  }),
  deal(ID.dealMyOverdueActivity, "Meus negócios com atividades atrasadas", {
    conditions: [MINE, OPEN, { field: "nextActivityAt", op: "lt", value: "today" }],
  }),
  deal(ID.dealMyNextActivityToday, "Meus negócios com próxima atividade hoje", {
    conditions: [MINE, OPEN, { field: "nextActivityAt", op: "eq", value: "today" }],
  }),
  deal(ID.dealMyRotting, "Meus negócios parados", { conditions: [MINE], rotting: true }),
  deal(ID.dealMyClosingThisMonth, "Meus negócios com fechamento neste mês", {
    conditions: [MINE, OPEN, { field: "expectedCloseDate", op: "eq", value: "this_month" }],
  }),
  deal(ID.dealGoneQuiet, "Negócios sem contato (30 dias)", {
    conditions: [OPEN, { field: "lastActivityAt", op: "lt", value: "last_30_days" }],
  }),
  deal(ID.dealWonThisMonth, "Ganhos neste mês", {
    conditions: [
      { field: "status", op: "eq", value: "won" },
      { field: "wonTime", op: "eq", value: "this_month" },
    ],
  }),
];
