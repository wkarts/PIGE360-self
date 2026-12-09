namespace PigeOnline {
  export interface Entity { id:string; version:number; created_at:string }
  export interface Account extends Entity {marital_status?:string;occupation?:string;birth_date?:string|null;rg?:string;rg_issuer?:string;birth_certificate?:string;mother_name?:string;father_name?:string;postal_code?:string;street?:string;address_number?:string;address_complement?:string;district?:string;city?:string;state?:string;country?:string;school_id:string; name:string; email:string; cpf:string|null; phone:string; address:string; email_verified:boolean;phone_verified:boolean;whatsapp_opt_in:boolean}
  export interface Person {student_profile?:StudentProfile;rg_state?:string;rg_issued_on?:string|null;birth_city?:string;birth_state?:string;nationality?:string;sex?:string;race_color?:string;emergency_contact_name?:string;emergency_contact_phone?:string;rg?:string;rg_issuer?:string;birth_certificate?:string;mother_name?:string;father_name?:string;postal_code?:string;street?:string;address_number?:string;address_complement?:string;district?:string;city?:string;state?:string;country?:string;name:string;social_name:string;cpf:string|null;birth_date:string|null;email:string;phone:string;address:string;notes:string;is_guardian:boolean;previous_school?:string}
  export interface EnrollmentDetails {
    religion:string;resides_with:''|'parents'|'mother'|'father'|'other';resides_with_other:string;
    has_health_plan:boolean|null;preferred_hospital:string;continuous_medication:boolean|null;has_allergies:boolean|null;
    has_disability:boolean|null;disabilities:string[];has_learning_disorder:boolean|null;learning_disorders:string[];image_authorization:boolean|null;
  }
  export interface StudentProfile {nis:string;sus_card:string;health_plan:string;allergies:string;medications:string;health_notes:string;special_needs:string;authorized_transport:string;student_notes:string;enrollment_details:EnrollmentDetails}
  export const disabilities:Record<string,string>={blindness:'Cegueira',deafness:'Surdez',deafblindness:'Surdocegueira',intellectual_disability:'Deficiência intelectual',low_vision:'Baixa visão',hearing_impairment:'Deficiência auditiva',physical_disability:'Deficiência física',multiple_disabilities:'Deficiência múltipla',autism:'Transtorno do espectro autista',giftedness:'Altas habilidades ou superdotação'};
  export const learningDisorders:Record<string,string>={dyscalculia:'Discalculia ou outro transtorno da matemática e raciocínio lógico',dysgraphia:'Disgrafia',dysorthographia:'Disortografia ou outro transtorno da escrita e ortografia',speech_disorder:'Dislalia ou outro transtorno da linguagem e comunicação',dyslexia:'Dislexia',adhd:'Transtorno do Déficit de Atenção com Hiperatividade (TDAH)',auditory_processing_disorder:'Transtorno do Processamento Auditivo Central (TPAC)'};
  export const residenceLabels:Record<string,string>={parents:'Pais',mother:'Mãe',father:'Pai',other:'Outros'};
  export function studentProfile(saved?:Partial<StudentProfile>):StudentProfile {
    const details:EnrollmentDetails={religion:'',resides_with:'',resides_with_other:'',has_health_plan:null,preferred_hospital:'',continuous_medication:null,has_allergies:null,has_disability:null,disabilities:[],has_learning_disorder:null,learning_disorders:[],image_authorization:null,...saved?.enrollment_details};
    return {nis:'',sus_card:'',health_plan:'',allergies:'',medications:'',health_notes:'',special_needs:'',authorized_transport:'',student_notes:'',...saved,enrollment_details:{...details,disabilities:[...details.disabilities],learning_disorders:[...details.learning_disorders]}};
  }
  export const answer=(value:boolean|null|undefined):string=>value===true?'Sim':value===false?'Não':'Não informado';
  export function profileRows(saved?:Partial<StudentProfile>):[string,string][] {
    if(!saved)return [];
    const profile=studentProfile(saved),details=profile.enrollment_details;
    return [['Religião',details.religion],['Reside com',residenceLabels[details.resides_with]||''],['Outras pessoas com quem reside',details.resides_with_other],
      ['Possui plano de saúde',answer(details.has_health_plan)],['Plano de saúde',profile.health_plan],['Hospital de preferência',details.preferred_hospital],
      ['Condições médicas especiais',profile.health_notes],['Uso contínuo de medicamentos',answer(details.continuous_medication)],['Medicamentos',profile.medications],
      ['Possui alergias',answer(details.has_allergies)],['Alergias',profile.allergies],['Deficiência, TEA ou altas habilidades',answer(details.has_disability)],
      ['Tipos informados',details.disabilities.map(key=>disabilities[key]||key).join('; ')],['Transtornos que impactam a aprendizagem',answer(details.has_learning_disorder)],
      ['Transtornos informados',details.learning_disorders.map(key=>learningDisorders[key]||key).join('; ')],['Necessidades de apoio',profile.special_needs],
      ['Autorização de uso da imagem',answer(details.image_authorization)],['NIS',profile.nis],['Cartão SUS',profile.sus_card],['Transporte autorizado',profile.authorized_transport],['Observações do aluno',profile.student_notes]].filter((row):row is [string,string]=>Boolean(row[1]));
  }
  export interface Group {id:string;name:string;grade:string;shift:string;year:string;unit:string;vacancies:number}
  export interface Campaign extends Entity {fee_enabled?:boolean;fee_amount?:string|null;fee_billing_type?:"PIX"|"BOLETO";fee_connection_id?:string|null;fee_due_days?:number;show_student_portal_button:boolean;student_portal_url:string;academic_year_id?:string|null;slug:string;title:string;instructions:string;privacy_notice:string;terms_version:string;class_group_ids:string[];opens_on:string;closes_on:string;active:boolean;require_verified_contact:boolean;require_documents:boolean;require_payment_before_enrollment:boolean;payment_reservation_hours:number|null;contract_template_id:string|null;school_name:string;school_id:string;groups:Group[];accepting:boolean}
  export interface DocType {id:string;name:string;required:boolean}
  export interface Attachment extends Entity {document_type_id:string;original_name:string;sha256:string;mime_type:string;size:number;review_status:string;review_note:string}
  export interface Message extends Entity {text:string;internal:boolean;kind:string;actor_id:string|null;account_id:string|null}
  export interface Issued extends Entity {kind:string;file_id:string;template_id?:string|null;template_version:string;issue_revision?:number;signature_status?:string;superseded?:boolean;downloadable?:boolean}
  export interface Admission extends Entity {campaign_id:string;account_id:string;number:string;class_group_id:string;student_data:Person;guardian_snapshot:Partial<Account>;relationship:string;notes:string;status:string;status_label:string;campaign_title:string;class_name:string;attachments:Attachment[];messages:Message[];document_types:DocType[];account?:Account;enrollment_id:string|null;student_id:string|null;enrollment?:{id:string;number:string;status:string;status_label?:string};issued_documents:Issued[];preserved_contracts?:Issued[];contract_template_id?:string|null;contract_template_version?:number|null;contract_template_revision_sha256?:string;contract_correction_open?:boolean;reservation?:{status:string;payment_deadline:string|null;paid_at:string|null};contract:{academic_year_id?:string;available_template_version?:number|null;signing_order?:string;required:boolean;template_id:string|null;template_version:number|null;issued_document_id:string|null;issued_document_version?:number|null;issue_revision?:number;correction_pending?:boolean;signature_status:string};consent:{terms_version?:string;accepted_at?:string;legal_responsibility?:boolean}}
  export interface Page<T> {items:T[];total:number;page:number;page_size:number}
  export interface ConnectConfig {base_url:string;instance:string;send_text_path:string;connection_state_path:string;api_key_header:string;auth_scheme:string;number_field:string;text_field:string;message_id_path:string;contract_confirmed:boolean}
  export interface Connection extends Entity {provider:string;enabled:boolean;environment:string;config:Partial<ConnectConfig>;api_key_configured:boolean;webhook_token_configured:boolean;webhook_path:string;last_test_ok:boolean|null;last_test_at:string|null}
  export interface Job extends Entity {kind:string;status:string;attempts:number;error_code:string;delivery_status:string;remote_id:string}
  export interface Charge extends Entity {admission_id:string|null;enrollment_id:string|null;description:string;amount:string;due_on:string;billing_type:string;required_for_enrollment:boolean;status:string;remote_payment_id:string|null;invoice_url:string;bank_slip_url:string;pix_copy_paste:string;pix_image:string;pix_expires_at:string;payer_snapshot?:Partial<Account>}
  export interface BankEvent extends Entity {source:string;previous_status:string;status:string}
  export const statuses:Record<string,string>={held:'Vaga reservada · aguardando pagamento',paid:'Vaga reservada · pagamento recebido',expired:'Reserva vencida',review:'Reserva em análise',consumed:'Reserva convertida em matrícula',released:'Vaga liberada',draft:'Rascunho',submitted:'Enviada',under_review:'Em análise',changes_requested:'Correção solicitada',waitlisted:'Lista de espera',approved:'Aprovada / em preparação',enrolled:'Inscrição efetivada',rejected:'Indeferida',withdrawn:'Desistência',queued:'Na fila',pending:'Aguardando',processing:'Processando',completed:'Concluído',confirmed:'Confirmado / aguardando recebimento',received:'Recebido',received_external:'Baixa externa (não bancária)',overdue:'Vencido',cancelled:'Cancelado',refunded:'Estornado',refund_requested:'Estorno em análise',partially_refunded:'Estorno parcial',disputed:'Em disputa',awaiting_review:'Conferência necessária',failed:'Falhou',uncertain:'Resultado incerto',retry:'Nova tentativa programada',validated:'Validado',sent:'Enviada ao provedor',delivered:'Entregue',read:'Lida',active:'Ativa'};
  export function label(value:string):string{return statuses[value]||value;}
  export function dateTime(value:string|null|undefined):string{if(!value)return '—';const timestamp=/(?:Z|[+-]\d{2}:\d{2})$/.test(value)?value:value+'Z';return new Date(timestamp).toLocaleString('pt-BR',{timeZone:'America/Bahia',dateStyle:'short',timeStyle:'short'});}
  export function date(value:string|undefined):string{return value?new Date(value.length===10?value+'T12:00:00Z':value).toLocaleDateString('pt-BR',{timeZone:'America/Bahia'}):'—';}
  export function money(value:string):string{return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(value));}
  // A chave de idempotência não é credencial. getRandomValues também permite
  // validação local; produção continua exigindo HTTPS para sessão/PWA.
  export function newId():string {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
    const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  export function person():Person{return {name:'',social_name:'',cpf:null,birth_date:null,email:'',phone:'',address:'',notes:'',is_guardian:false};}
  export function publicURL(slug:string):string{return location.origin+'/online?campaign='+encodeURIComponent(slug);}
  export function safeLink(value:string):string{try{const u=new URL(value);return u.protocol==='https:'&&!u.username?u.href:'';}catch{return '';}}
}
