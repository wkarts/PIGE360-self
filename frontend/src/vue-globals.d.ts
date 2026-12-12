declare const Vue: {
  toRaw<T>(value:T):T;
  provide(key:string,value:unknown):void;
  inject<T>(key:string,fallback:T):T;
  reactive<T extends object>(value: T): T;
  createApp(options: { setup: () => object; render: Function; components?: Record<string,object> }): { component?(name:string, component:object):void; mount: (selector: string|Element) => void; unmount:()=>void };
  useId(): string;
  nextTick(callback?: () => void): Promise<void>;
  onMounted(callback: () => void): void;
  onUnmounted(callback: () => void): void;
  onBeforeUnmount(callback: () => void): void;
  watch<T>(source: () => T, callback: (value: T, previous: T) => void): () => void;
  computed<T>(getter: () => T): { readonly value: T };
};
declare const PigeRenders: { documentEditor: Function; assistantOperator: Function; assistantCore: Function; workshops: Function; operations: Function; operationField: Function; operationPager: Function; operationPortal: Function; asaas: Function; educacenso: Function; contractValue: Function; enrollmentWorkflow: Function; academicPreparation: Function; notificationEmail: Function; familyPortal: Function; teacherPortal: Function; portalMail: Function; portalProtocols: Function; actionDialog: Function; app: Function; camera: Function; users: Function; portal: Function; expansion: Function; diagnostics: Function; assist: Function; diary: Function; contracts: Function; signing: Function; reports: Function; legacyImport: Function; learning: Function; community: Function; news: Function; mailcow: Function; audit: Function; email: Function; lifecycle: Function };

interface HTMLElement { moveBefore?(node:Node, before:Node|null):void }
