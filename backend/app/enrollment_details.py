"""Complementos da ficha de matrícula; identidade, saúde livre e família ficam nos cadastros nativos."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

RESIDENCE_LABELS = {'parents': 'Pais', 'mother': 'Mãe', 'father': 'Pai', 'other': 'Outros'}
DISABILITY_LABELS = {
    'blindness': 'Cegueira', 'deafness': 'Surdez', 'deafblindness': 'Surdocegueira',
    'intellectual_disability': 'Deficiência intelectual', 'low_vision': 'Baixa visão',
    'hearing_impairment': 'Deficiência auditiva', 'physical_disability': 'Deficiência física',
    'multiple_disabilities': 'Deficiência múltipla', 'autism': 'Transtorno do espectro autista',
    'giftedness': 'Altas habilidades ou superdotação',
}
LEARNING_DISORDER_LABELS = {
    'dyscalculia': 'Discalculia ou outro transtorno da matemática e raciocínio lógico',
    'dysgraphia': 'Disgrafia', 'dysorthographia': 'Disortografia ou outro transtorno da escrita e ortografia',
    'speech_disorder': 'Dislalia ou outro transtorno da linguagem e comunicação',
    'dyslexia': 'Dislexia', 'adhd': 'Transtorno do Déficit de Atenção com Hiperatividade (TDAH)',
    'auditory_processing_disorder': 'Transtorno do Processamento Auditivo Central (TPAC)',
}


class EnrollmentDetails(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    religion: str = Field(default='', max_length=120)
    resides_with: Literal['', 'parents', 'mother', 'father', 'other'] = ''
    resides_with_other: str = Field(default='', max_length=240)
    has_health_plan: bool | None = None
    preferred_hospital: str = Field(default='', max_length=180)
    continuous_medication: bool | None = None
    has_allergies: bool | None = None
    has_disability: bool | None = None
    disabilities: list[Literal['blindness', 'deafness', 'deafblindness', 'intellectual_disability',
        'low_vision', 'hearing_impairment', 'physical_disability', 'multiple_disabilities',
        'autism', 'giftedness']] = Field(default_factory=list, max_length=10)
    has_learning_disorder: bool | None = None
    learning_disorders: list[Literal['dyscalculia', 'dysgraphia', 'dysorthographia', 'speech_disorder',
        'dyslexia', 'adhd', 'auditory_processing_disorder']] = Field(default_factory=list, max_length=7)
    image_authorization: bool | None = None

    @model_validator(mode='after')
    def consistent_answers(self):
        for present, choices, label in ((self.has_disability, self.disabilities, 'deficiência/TEA/altas habilidades'),
                                       (self.has_learning_disorder, self.learning_disorders, 'transtornos de aprendizagem')):
            if len(set(choices)) != len(choices):
                raise ValueError('Há opções repetidas em ' + label + '.')
            if present is False and choices:
                raise ValueError('Confira a resposta Não e os tipos selecionados em ' + label + '.')
        return self
