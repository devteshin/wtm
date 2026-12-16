import { RouteRecordRaw, createRouter, createWebHistory } from "vue-router";
import { ElMessage } from "element-plus";
import type { RouteLocationNormalized, NavigationGuardNext } from "vue-router";
import useApplicationStore from "@/store";

function guardValidStockId(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
  next: NavigationGuardNext
) {
  const stockID = Number(to.params.stockID);

  if (!Number.isInteger(stockID) || stockID <= 0) {
    ElMessage.error('Некорректный ID склада');
    return next({ path: "/" }); // редирект на "/"
  }

  next();
}


const routes: Array<RouteRecordRaw> = [
    {
        path: "/login",
        component: () => import("@/Pages/LoginPage.vue")
    },
    {
        path: "/",
        component: () => import("@/Pages/StocksPage.vue")
    },
    {
        path: "/stock/:stockID",
        component: () => import("@/Pages/TasksListPage.vue"),
        props: route => ({
            stockID: (typeof route.params.stockID === "string") ? parseInt(route.params.stockID) : null
        }),
        beforeEnter: guardValidStockId,
    },
    {
        path: "/stock/:stockID/task/:taskID/material/:materialID",
        component: () => import("@/Pages/TaskPage/index.vue"),
        props: route => ({
            stockID: (typeof route.params.stockID === "string") ? parseInt(route.params.stockID) : null,
            taskID: (typeof route.params.taskID === "string") ? parseInt(route.params.taskID) : null,
            materialID: (typeof route.params.materialID === "string") ? parseInt(route.params.materialID) : null
        }),
        beforeEnter: guardValidStockId,
    },
    {
        path: "/stock/:stockID/operations",
        component: () => import("@/Pages/OperationsListPage.vue"),
        props: route => ({
            stockID: (typeof route.params.stockID === "string") ? parseInt(route.params.stockID) : null
        }),
        beforeEnter: guardValidStockId,
    },
    {
        path: "/stock/:stockID/operation/:operationID",
        component: () => import("@/Pages/OperationPage/OperationDocsTable.vue"),
        props: route => ({
            stockID: (typeof route.params.stockID === "string") ? parseInt(route.params.stockID) : null,
            operationID: (typeof route.params.operationID === "string") ? parseInt(route.params.operationID) : null
        }),
        beforeEnter: guardValidStockId,
    },
    {
        path: "/stock/:stockID/operation/:operationID/doc/:docID/",
        component: () => import("@/Pages/OperationPage/OperationDoc.vue"),
        props: route => ({
            stockID: (typeof route.params.stockID === "string") ? parseInt(route.params.stockID) : null,
            operationID: (typeof route.params.operationID === "string") ? parseInt(route.params.operationID) : null,
            docID: (typeof route.params.docID === "string") ? parseInt(route.params.docID) : null
        }),
        beforeEnter: guardValidStockId,
    },
    {
        path: "/material",
        component: () => import("@/Pages/MaterialsPage/MaterialsPage.vue"),
    },
    {
        path: "/production",
        component: () => import("@/Pages/ProductionPage/ProductionPage.vue"),
    },
    {
        path: "/metrics",
        component: () => import("@/Pages/MetricsPage/MetricsPage.vue"),
    },
    {
        path: "/zone_parser",
        component: () => import("@/Pages/TestParser.vue")
    },
    {
        path: "/zone_map",
        component: () => import("@/Pages/ZoneMap.vue")
    },
    {
        path: "/zone_page",
        component: () => import("@/Pages/ZonesPage/ZoneDocsPage.vue")
    },
    {
        path: "/measurements",
        component: () => import("@/Pages/MeasurementPage/MeasurementPage.vue"),
        props: route => {
        const editable = route.query.editable !== "0";
        return { editable };
        },
    },
    {
        path: "/measurements_control",
        component: () => import("@/Pages/MeasurementPage/MeasurementsMultiLayout.vue"),
    },
    {
        path: '/test_receipt',
        component: () => import('@/components/documents/receipt/ReceiptDoc.vue'),
    },
    {
        path: '/test_receipt_contracts',
        component: () => import('@/components/documents/receipt-contract/ReceiptContracts.vue'),
    },
    {
        path: '/test_scada',
        component: () => import('@/Pages/TestScada.vue')
    },
    {
    path: '/test_contract_shipment',
    component: () => import('@/components/documents/contract-shipment/TestContractShipmentDoc.vue'),
    },

    
    {
    path: "/:pathMatch(.*)*",
    redirect: "/"
    },


];
const router = createRouter({
    history: createWebHistory(),
    routes: routes
});
/** проверка токена перед каждым переходом на страницу */
//router.beforeEach(() => useApplicationStore().checkToken());

router.beforeEach((to) => {
    const store = useApplicationStore();
    store.checkToken();

    if (!store.currentUser) {
        return to.path === "/login" ? true : { path: "/login" };
    }

    const role = store.currentUser.role_id;
    if (role === 3 && to.path !== "/measurements") return { path: "/measurements" };

    return true;
});

/** обертка для PWA */
router.isReady().then(async () => {
    const { registerSW } = await import("virtual:pwa-register");
    return registerSW({ immediate: true });
}).catch(reason => {
    // eslint-disable-next-line no-console
    console.error(reason);
});

export default router;
