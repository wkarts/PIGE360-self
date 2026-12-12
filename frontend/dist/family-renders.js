/* Vue pré-compilado; sem eval em runtime. */
var _Vue=Vue; var PigeRenders={assistantOperator:function render(_ctx, _cache) {
  with (_ctx) {
    const { toDisplayString: _toDisplayString, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, createElementVNode: _createElementVNode } = _Vue

    return (_openBlock(), _createElementBlock("section", { "aria-label": "Assistente integrado" }, [(state.error)
      ? (_openBlock(), _createElementBlock("div", {
          key: 0,
          class: "alert error",
          role: "alert"
        }, _toDisplayString(state.error), 1))
      : _createCommentVNode("", true), _createElementVNode("div", { id: state.target }, null, 8, ["id"])]))
  }
},workshops:function render(_ctx, _cache) {
  with (_ctx) {
    const { toDisplayString: _toDisplayString, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, renderList: _renderList, Fragment: _Fragment, normalizeClass: _normalizeClass, createElementVNode: _createElementVNode, vModelText: _vModelText, withDirectives: _withDirectives, createTextVNode: _createTextVNode, vModelSelect: _vModelSelect, withModifiers: _withModifiers, vModelCheckbox: _vModelCheckbox, withKeys: _withKeys, vShow: _vShow, Teleport: _Teleport, createBlock: _createBlock } = _Vue

    return (_openBlock(), _createElementBlock("section", {
      class: _normalizeClass({panel:!admin,'workshop-manager':admin}),
      "aria-busy": state.busy,
      "data-workspace-dirty": dialogDirty()
    }, [
      (state.error && !(admin && dialogTitle()))
        ? (_openBlock(), _createElementBlock("p", {
            key: 0,
            class: "alert error",
            role: "alert"
          }, _toDisplayString(state.error), 1))
        : _createCommentVNode("", true),
      (state.notice && !(admin && dialogTitle()))
        ? (_openBlock(), _createElementBlock("p", {
            key: 1,
            class: "alert success",
            role: "status"
          }, _toDisplayString(state.notice), 1))
        : _createCommentVNode("", true),
      (admin && catalogKinds.length)
        ? (_openBlock(), _createElementBlock("div", {
            key: 2,
            class: "tabs",
            role: "tablist",
            "aria-label": "Seções desta página de atividades",
            onKeydown: workshopKeys
          }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(catalogKinds, (kind) => {
            return (_openBlock(), _createElementBlock("button", {
              key: kind,
              id: workshopId+'-'+kind,
              type: "button",
              role: "tab",
              "aria-controls": workshopId+'-panel',
              "aria-selected": state.kind===kind,
              tabindex: state.kind===kind?0:-1,
              class: _normalizeClass({active:state.kind===kind}),
              disabled: state.busy||!!dialogTitle(),
              onClick: $event => (selectKind(kind))
            }, _toDisplayString(kind==='activities'?'Atividades':kinds[kind]), 11, ["id", "aria-controls", "aria-selected", "tabindex", "disabled", "onClick"]))
          }), 128))], 40, ["onKeydown"]))
        : _createCommentVNode("", true),
      _createElementVNode("div", {
        id: admin&&catalogKinds.length ? workshopId+'-panel':undefined,
        role: admin&&catalogKinds.length?'tabpanel':undefined,
        "aria-labelledby": admin&&catalogKinds.length?workshopId+'-'+state.kind:undefined,
        tabindex: admin&&catalogKinds.length?0:undefined
      }, [_createElementVNode("fieldset", {
        disabled: state.busy || (admin && !!dialogTitle()),
        class: "dialog-fields"
      }, [
        (state.tab==='catalog')
          ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("h2", { class: "sr-only" }, _toDisplayString(kinds[state.kind]), 1), _createElementVNode("form", {
              "data-workspace-filter": "",
              role: "search",
              "aria-label": 'Buscar em '+kinds[state.kind],
              onSubmit: _withModifiers(refreshCatalog, ["prevent"])
            }, [_createElementVNode("div", { class: "filter-bar collection-bar" }, [
              _createElementVNode("label", { class: "search-field" }, [(_openBlock(), _createElementBlock("svg", {
                class: "ui-icon",
                "aria-hidden": "true"
              }, [_createElementVNode("use", { href: "/ui-icons.svg#search" })])), _withDirectives(_createElementVNode("input", {
                type: "search",
                "onUpdate:modelValue": $event => ((state.catalogQuery) = $event),
                "aria-label": "Buscar neste cadastro",
                placeholder: 'Buscar em '+kinds[state.kind].toLocaleLowerCase('pt-BR')+'…'
              }, null, 8, ["onUpdate:modelValue", "placeholder"]), [[_vModelText, state.catalogQuery]])]),
              (facetLabel())
                ? (_openBlock(), _createElementBlock("button", {
                    key: 0,
                    type: "button",
                    class: "registry-filter-toggle",
                    "aria-expanded": state.filtersOpen,
                    "aria-controls": workshopId+'-filters',
                    onClick: $event => (state.filtersOpen=!state.filtersOpen)
                  }, [(_openBlock(), _createElementBlock("svg", {
                    class: "ui-icon",
                    "aria-hidden": "true"
                  }, [_createElementVNode("use", { href: "/ui-icons.svg#sliders" })])), _createTextVNode(" Filtros "), filterCount
                    ? (_openBlock(), _createElementBlock("span", {
                        key: 0,
                        class: "badge"
                      }, _toDisplayString(filterCount), 1))
                    : _createCommentVNode("", true)], 8, ["aria-expanded", "aria-controls", "onClick"]))
                : _createCommentVNode("", true),
              _createElementVNode("span", {
                class: "muted small",
                role: "status"
              }, _toDisplayString(visibleRows.length) + " de " + _toDisplayString(list(state.kind).length) + " " + _toDisplayString(list(state.kind).length===1?'registro':'registros'), 1),
              (state.catalogQuery || filterCount)
                ? (_openBlock(), _createElementBlock("button", {
                    key: 1,
                    type: "button",
                    class: "link-button",
                    onClick: resetCatalogSearch
                  }, "Limpar busca", 8, ["onClick"]))
                : _createCommentVNode("", true),
              _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", {
                type: "submit",
                class: "btn btn-secondary"
              }, "Atualizar"), (can('workshops.manage') && !prerequisite())
                ? (_openBlock(), _createElementBlock("button", {
                    key: 0,
                    type: "button",
                    class: "btn btn-primary",
                    onClick: $event => (edit())
                  }, _toDisplayString(sections[state.kind].create), 9, ["onClick"]))
                : _createCommentVNode("", true)])
            ]), (facetLabel())
              ? (_openBlock(), _createElementBlock("div", {
                  key: 0,
                  id: workshopId+'-filters',
                  class: _normalizeClass(["registry-filters collection-filters", {'filters-open':state.filtersOpen}])
                }, [_createElementVNode("label", { class: "field" }, [_createTextVNode(_toDisplayString(facetLabel()), 1), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.catalogFacet) = $event) }, [_createElementVNode("option", { value: "" }, "Todas as opções"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(facetOptions, (option) => {
                  return (_openBlock(), _createElementBlock("option", {
                    key: option.id,
                    value: option.id
                  }, _toDisplayString(option.name), 9, ["value"]))
                }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.catalogFacet]])]), hasPeriod
                  ? (_openBlock(), _createElementBlock("label", {
                      key: 0,
                      class: "field"
                    }, [_createTextVNode(_toDisplayString(state.kind==='campaigns'?'Período de inscrição em':'Vigente em'), 1), _withDirectives(_createElementVNode("input", {
                      type: "date",
                      "onUpdate:modelValue": $event => ((state.catalogDate) = $event)
                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.catalogDate]])]))
                  : _createCommentVNode("", true)], 10, ["id"]))
              : _createCommentVNode("", true)], 40, ["aria-label", "onSubmit"]), (!list(state.kind).length && !state.busy && !state.error)
              ? (_openBlock(), _createElementBlock("div", {
                  key: 0,
                  class: "empty-state"
                }, [_createElementVNode("h3", null, _toDisplayString(sections[state.kind].empty), 1), _createElementVNode("p", null, _toDisplayString(sections[state.kind].guidance), 1), (prerequisite())
                  ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("p", null, "O primeiro passo é cadastrar " + _toDisplayString(({types:'um tipo de atividade',activities:'uma atividade',groups:'uma turma'})[prerequisite()]) + ".", 1), (can('workshops.manage'))
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          type: "button",
                          class: "btn btn-secondary",
                          onClick: $event => (prerequisite()==='types' ? newPrerequisite() : visitCatalog(prerequisite()))
                        }, _toDisplayString(({types:'Cadastrar tipo de atividade',activities:'Ir para atividades e oficinas',groups:'Abrir cadastro de turmas'})[prerequisite()]), 9, ["onClick"]))
                      : _createCommentVNode("", true)], 64))
                  : _createCommentVNode("", true)]))
              : (list(state.kind).length && !visibleRows.length)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 1,
                    class: "empty-state"
                  }, [_createElementVNode("p", null, "Nenhum registro corresponde à busca.")]))
                : (visibleRows.length)
                  ? (_openBlock(), _createElementBlock("div", {
                      key: 2,
                      class: "panel table-scroll record-list",
                      tabindex: "0",
                      role: "region",
                      "aria-label": kinds[state.kind]
                    }, [_createElementVNode("table", null, [_createElementVNode("caption", { class: "sr-only" }, _toDisplayString(kinds[state.kind]), 1), _createElementVNode("thead", null, [_createElementVNode("tr", null, [_createElementVNode("th", { scope: "col" }, "Nome"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(sections[state.kind].columns.filter(Boolean), (column) => {
                      return (_openBlock(), _createElementBlock("th", {
                        key: column,
                        scope: "col"
                      }, _toDisplayString(column), 1))
                    }), 128)), (can('workshops.manage') || state.kind==='campaigns')
                      ? (_openBlock(), _createElementBlock("th", {
                          key: 0,
                          scope: "col"
                        }, "Ações"))
                      : _createCommentVNode("", true)])]), _createElementVNode("tbody", null, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(pageRows, (row) => {
                      return (_openBlock(), _createElementBlock("tr", { key: row.id }, [_createElementVNode("td", { "data-label": "Nome" }, [_createElementVNode("div", { class: "record-value" }, [_createElementVNode("strong", null, _toDisplayString(row.name), 1), (row.kind==='groups')
                        ? (_openBlock(), _createElementBlock("small", { key: 0 }, _toDisplayString(instructorLabels.get(row.id)?.join(', ') || 'Sem instrutor vigente'), 1))
                        : _createCommentVNode("", true)])]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(catalogCells(row), (value, i) => {
                        return (_openBlock(), _createElementBlock("td", {
                          key: i,
                          "data-label": sections[state.kind].columns[i]
                        }, [_createElementVNode("span", { class: _normalizeClass({badge:row.kind==='campaigns' && i===1}) }, _toDisplayString(value), 3)], 8, ["data-label"]))
                      }), 128)), (can('workshops.manage') || state.kind==='campaigns')
                        ? (_openBlock(), _createElementBlock("td", {
                            key: 0,
                            "data-label": "Ações"
                          }, [_createElementVNode("div", { class: "actions compact workshop-actions" }, [(can('workshops.manage'))
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 0,
                                type: "button",
                                class: "link-button",
                                onClick: $event => (edit(row))
                              }, "Editar", 8, ["onClick"]))
                            : _createCommentVNode("", true), (row.kind==='groups' && can('workshops.manage'))
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 1,
                                class: "link-button",
                                onClick: $event => (assign(row))
                              }, "Instrutores", 8, ["onClick"]))
                            : _createCommentVNode("", true), (row.kind==='campaigns')
                            ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [(can('workshops.manage'))
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 0,
                                    class: "link-button",
                                    onClick: $event => (publication(row,'preview'))
                                  }, "Revisar página", 8, ["onClick"]))
                                : _createCommentVNode("", true), (row.url)
                                ? (_openBlock(), _createElementBlock("a", {
                                    key: 1,
                                    href: row.url,
                                    target: "_blank",
                                    rel: "noopener"
                                  }, "Abrir link", 8, ["href"]))
                                : _createCommentVNode("", true), (can('workshops.publish') && (row.url || row.state!=='closed'))
                                ? (_openBlock(), _createElementBlock("details", { key: 2 }, [_createElementVNode("summary", null, "Mais ações"), _createElementVNode("div", { class: "actions compact" }, [(row.url)
                                    ? (_openBlock(), _createElementBlock("button", {
                                        key: 0,
                                        type: "button",
                                        class: "link-button",
                                        onClick: $event => (qr(row.id))
                                      }, "Baixar QR Code", 8, ["onClick"]))
                                    : _createCommentVNode("", true), (row.state==='published')
                                    ? (_openBlock(), _createElementBlock("button", {
                                        key: 1,
                                        type: "button",
                                        class: "link-button",
                                        onClick: $event => (publication(row,'pause'))
                                      }, "Pausar", 8, ["onClick"]))
                                    : _createCommentVNode("", true), (row.state!=='closed')
                                    ? (_openBlock(), _createElementBlock("button", {
                                        key: 2,
                                        type: "button",
                                        class: "link-button",
                                        onClick: $event => (publication(row,'close'))
                                      }, "Encerrar", 8, ["onClick"]))
                                    : _createCommentVNode("", true)])]))
                                : _createCommentVNode("", true)], 64))
                            : _createCommentVNode("", true)])]))
                        : _createCommentVNode("", true)]))
                    }), 128))])])], 8, ["aria-label"]))
                  : _createCommentVNode("", true)], 64))
          : _createCommentVNode("", true),
        (state.campaign)
          ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
              _createElementVNode("h2", null, _toDisplayString(state.campaign.name), 1),
              _createElementVNode("p", null, _toDisplayString(state.campaign.description), 1),
              (state.campaign.poster)
                ? (_openBlock(), _createElementBlock("a", {
                    key: 0,
                    href: state.campaign.poster,
                    target: "_blank",
                    rel: "noopener"
                  }, "Ver cartaz externo", 8, ["href"]))
                : _createCommentVNode("", true),
              (state.campaign.poster_file)
                ? (_openBlock(), _createElementBlock("img", {
                    key: 1,
                    src: '/api/v1/family/workshop-campaigns/'+state.campaign.id+'/poster',
                    alt: "Cartaz da campanha",
                    style: {"max-width":"100%"}
                  }, null, 8, ["src"]))
                : _createCommentVNode("", true),
              guest
                ? (_openBlock(), _createElementBlock("div", { key: 2 }, [_createElementVNode("p", null, "Para inscrever um aluno vinculado, entre no portal da família."), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.campaign.offers, (o) => {
                    return (_openBlock(), _createElementBlock("details", null, [
                      _createElementVNode("summary", null, _toDisplayString(o.name), 1),
                      _createElementVNode("p", null, _toDisplayString(o.public_text), 1),
                      (o.price!=null)
                        ? (_openBlock(), _createElementBlock("p", { key: 0 }, _toDisplayString(money(o.price)) + " · " + _toDisplayString(o.frequency), 1))
                        : _createCommentVNode("", true),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(o.groups, (c) => {
                        return (_openBlock(), _createElementBlock("p", null, _toDisplayString(c.name) + " · " + _toDisplayString(c.options.map(g=>g.name).join(', ')), 1))
                      }), 256))
                    ]))
                  }), 256))]))
                : _createCommentVNode("", true)
            ], 64))
          : _createCommentVNode("", true),
        (!admin && !teacher && state.offers.length && (state.guardianId||guest))
          ? (_openBlock(), _createElementBlock("form", {
              key: 2,
              class: "panel form-grid",
              onSubmit: _withModifiers($event => (state.confirmReview?submit():review()), ["prevent"])
            }, [
              _createElementVNode("h3", { class: "wide" }, _toDisplayString(guest?'Inscrição de participante externo':'Nova inscrição'), 1),
              (!admin || !state.confirmReview)
                ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                    admin
                      ? (_openBlock(), _createElementBlock("h3", {
                          key: 0,
                          class: "wide"
                        }, "Origem da inscrição"))
                      : _createCommentVNode("", true),
                    admin
                      ? (_openBlock(), _createElementBlock("label", {
                          key: 1,
                          class: "field"
                        }, [_createTextVNode("Campanha"), _withDirectives(_createElementVNode("select", {
                          "aria-label": "Campanha",
                          "onUpdate:modelValue": $event => ((state.campaignId) = $event),
                          onChange: $event => {state.offerId='';resetOrder()}
                        }, [_createElementVNode("option", { value: "" }, "Balcão sem campanha"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('campaigns'), (c) => {
                          return (_openBlock(), _createElementBlock("option", { value: c.id }, _toDisplayString(c.name), 9, ["value"]))
                        }), 256))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.campaignId]])]))
                      : _createCommentVNode("", true),
                    _createElementVNode("label", { class: "field" }, [_createTextVNode("Oferta"), _withDirectives(_createElementVNode("select", {
                      "aria-label": "Oferta",
                      required: "",
                      "onUpdate:modelValue": $event => ((state.offerId) = $event),
                      onChange: $event => (resetOrder())
                    }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(availableOffers(), (o) => {
                      return (_openBlock(), _createElementBlock("option", { value: o.id }, _toDisplayString(o.name), 9, ["value"]))
                    }), 256))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.offerId]])]),
                    (admin && !availableOffers().length)
                      ? (_openBlock(), _createElementBlock("p", {
                          key: 2,
                          class: "wide alert info"
                        }, _toDisplayString(state.campaignId ? 'Esta campanha ainda não tem ofertas.' : 'Cadastre uma oferta antes de registrar uma inscrição.'), 1))
                      : _createCommentVNode("", true),
                    (selectedOffer())
                      ? (_openBlock(), _createElementBlock(_Fragment, { key: 3 }, [
                          (selectedOffer().public_text)
                            ? (_openBlock(), _createElementBlock("p", {
                                key: 0,
                                class: "wide"
                              }, _toDisplayString(selectedOffer().public_text), 1))
                            : _createCommentVNode("", true),
                          (selectedOffer().price!=null)
                            ? (_openBlock(), _createElementBlock("p", { key: 1 }, _toDisplayString(money(selectedOffer().price)) + " " + _toDisplayString(selectedOffer().per_activity?'por oficina':'') + " · " + _toDisplayString(selectedOffer().frequency), 1))
                            : _createCommentVNode("", true),
                          admin
                            ? (_openBlock(), _createElementBlock("h3", {
                                key: 2,
                                class: "wide"
                              }, "Participante"))
                            : _createCommentVNode("", true),
                          (admin && selectedOffer().audience==='aberto')
                            ? (_openBlock(), _createElementBlock("label", { key: 3 }, [_withDirectives(_createElementVNode("input", {
                                type: "checkbox",
                                "onUpdate:modelValue": $event => ((state.external) = $event),
                                onChange: $event => (state.accepted=false)
                              }, null, 40, ["onUpdate:modelValue", "onChange"]), [[_vModelCheckbox, state.external]]), _createTextVNode("Participante externo")]))
                            : _createCommentVNode("", true),
                          (guest||state.external)
                            ? (_openBlock(), _createElementBlock(_Fragment, { key: 4 }, [
                                _createElementVNode("label", { class: "field" }, [_createTextVNode("Nome do participante"), _withDirectives(_createElementVNode("input", {
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.person.name) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[
                                  _vModelText,
                                  state.person.name,
                                  void 0,
                                  { trim: true }
                                ]])]),
                                _createElementVNode("label", { class: "field" }, [_createTextVNode("Nascimento"), _withDirectives(_createElementVNode("input", {
                                  required: "",
                                  type: "date",
                                  "onUpdate:modelValue": $event => ((state.person.birth_date) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.person.birth_date]])]),
                                _createElementVNode("label", { class: "field" }, [_createTextVNode("Responsável"), _withDirectives(_createElementVNode("input", {
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.person.guardian) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[
                                  _vModelText,
                                  state.person.guardian,
                                  void 0,
                                  { trim: true }
                                ]])]),
                                _createElementVNode("label", { class: "field" }, [_createTextVNode("Contato do responsável"), _withDirectives(_createElementVNode("input", {
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.person.contact) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[
                                  _vModelText,
                                  state.person.contact,
                                  void 0,
                                  { trim: true }
                                ]])])
                              ], 64))
                            : admin
                              ? (_openBlock(), _createElementBlock(_Fragment, { key: 5 }, [_createElementVNode("div", { class: "wide workshop-lookup" }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Buscar aluno"), _withDirectives(_createElementVNode("input", {
                                  type: "search",
                                  "onUpdate:modelValue": $event => ((state.studentSearch) = $event),
                                  onKeydown: _withKeys(_withModifiers(findStudents, ["prevent"]), ["enter"])
                                }, null, 40, ["onUpdate:modelValue", "onKeydown"]), [[_vModelText, state.studentSearch]])]), _createElementVNode("button", {
                                  type: "button",
                                  class: "btn btn-secondary",
                                  onClick: findStudents
                                }, "Buscar aluno", 8, ["onClick"])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Aluno"), _withDirectives(_createElementVNode("select", {
                                  "aria-label": "Aluno",
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.studentId) = $event),
                                  onChange: studentChanged
                                }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.students, (a) => {
                                  return (_openBlock(), _createElementBlock("option", { value: a.id }, _toDisplayString(a.person.name) + " · " + _toDisplayString(a.number), 9, ["value"]))
                                }), 256))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.studentId]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Responsável vinculado"), _withDirectives(_createElementVNode("select", {
                                  "aria-label": "Responsável vinculado",
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.guardianId) = $event)
                                }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.guardians, (g) => {
                                  return (_openBlock(), _createElementBlock("option", { value: g.person_id }, _toDisplayString(g.person.name), 9, ["value"]))
                                }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.guardianId]])])], 64))
                              : _createCommentVNode("", true),
                          admin
                            ? (_openBlock(), _createElementBlock("h3", {
                                key: 6,
                                class: "wide"
                              }, "Turmas e condições"))
                            : _createCommentVNode("", true),
                          (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(selectedOffer().groups, (g) => {
                            return (_openBlock(), _createElementBlock("fieldset", { class: "wide" }, [_createElementVNode("legend", null, _toDisplayString(g.name) + " · " + _toDisplayString(g.minimum===g.options.length?'Incluso':g.minimum+' a '+g.maximum+' escolhas'), 1), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(g.options, (o) => {
                              return (_openBlock(), _createElementBlock("label", { class: "list-row" }, [_createElementVNode("span", null, [_withDirectives(_createElementVNode("input", {
                                type: "checkbox",
                                "onUpdate:modelValue": $event => ((state.selected) = $event),
                                value: o.id,
                                disabled: g.minimum===g.options.length||state.confirmReview,
                                onChange: $event => (state.day='')
                              }, null, 40, ["onUpdate:modelValue", "value", "disabled", "onChange"]), [[_vModelCheckbox, state.selected]]), _createTextVNode(" " + _toDisplayString(o.name), 1)]), _createElementVNode("small", null, _toDisplayString(o.begin.slice(0,5)) + " – " + _toDisplayString(o.finish.slice(0,5)) + " · " + _toDisplayString(o.location), 1)]))
                            }), 256))]))
                          }), 256)),
                          (selectedOffer().kind==='diária')
                            ? (_openBlock(), _createElementBlock("label", {
                                key: 7,
                                class: "field"
                              }, [_createTextVNode("Data"), _withDirectives(_createElementVNode("select", {
                                required: "",
                                "onUpdate:modelValue": $event => ((state.day) = $event)
                              }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(dates(), (d) => {
                                return (_openBlock(), _createElementBlock("option", { value: d }, _toDisplayString(dayLabel(d)), 9, ["value"]))
                              }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.day]])]))
                            : _createCommentVNode("", true),
                          (selectedOffer().cancellation_policy)
                            ? (_openBlock(), _createElementBlock("p", {
                                key: 8,
                                class: "wide"
                              }, _toDisplayString(selectedOffer().cancellation_policy), 1))
                            : _createCommentVNode("", true),
                          (selectedOffer().term)
                            ? (_openBlock(), _createElementBlock("div", {
                                key: 9,
                                class: "wide"
                              }, [_createElementVNode("p", null, _toDisplayString(selectedOffer().term), 1), _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                required: "",
                                type: "checkbox",
                                "onUpdate:modelValue": $event => ((state.accepted) = $event)
                              }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.accepted]]), _createTextVNode("Li e aceito o termo da oferta.")])]))
                            : _createCommentVNode("", true)
                        ], 64))
                      : _createCommentVNode("", true)
                  ], 64))
                : _createCommentVNode("", true),
              (selectedOffer() && state.confirmReview)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 1,
                    class: "wide workshop-review"
                  }, [
                    _createElementVNode("h4", null, "Resumo do pedido"),
                    admin
                      ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("p", null, [_createElementVNode("strong", null, "Participante"), _createTextVNode(" " + _toDisplayString(state.external?state.person.name:state.students.find(s=>s.id===state.studentId)?.person.name), 1)]), _createElementVNode("p", null, [_createElementVNode("strong", null, "Responsável"), _createTextVNode(" " + _toDisplayString(state.external?state.person.guardian:state.guardians.find(g=>g.person_id===state.guardianId)?.person.name), 1)]), _createElementVNode("p", null, [_createElementVNode("strong", null, "Origem"), _createTextVNode(" " + _toDisplayString(list('campaigns').find(c=>c.id===state.campaignId)?.name || 'Balcão sem campanha'), 1)])], 64))
                      : _createCommentVNode("", true),
                    _createElementVNode("p", null, [_createElementVNode("strong", null, "Oferta"), _createTextVNode(" " + _toDisplayString(selectedOffer().name), 1)]),
                    _createElementVNode("p", null, [_createElementVNode("strong", null, "Turmas"), _createTextVNode(" " + _toDisplayString(selectedGroups().map(g=>g.name).join(', ')) + " " + _toDisplayString(dayLabel(state.day)), 1)]),
                    (selectedOffer().price!=null)
                      ? (_openBlock(), _createElementBlock("p", { key: 1 }, "Total " + _toDisplayString(money(selectedOffer().price*(selectedOffer().per_activity?state.selected.length:1))) + " · " + _toDisplayString(selectedOffer().frequency), 1))
                      : _createCommentVNode("", true),
                    (admin && selectedOffer().term && state.accepted)
                      ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Termo da oferta aceito."))
                      : _createCommentVNode("", true),
                    _createElementVNode("button", {
                      type: "button",
                      class: "btn btn-secondary",
                      onClick: $event => (state.confirmReview=false)
                    }, "Rever escolhas", 8, ["onClick"])
                  ]))
                : _createCommentVNode("", true),
              (selectedOffer())
                ? (_openBlock(), _createElementBlock("button", {
                    key: 2,
                    class: "btn btn-primary"
                  }, _toDisplayString(state.confirmReview?'Enviar inscrição':'Revisar inscrição'), 1))
                : _createCommentVNode("", true)
            ], 40, ["onSubmit"]))
          : _createCommentVNode("", true),
        (admin && state.tab==='records')
          ? (_openBlock(), _createElementBlock(_Fragment, { key: 3 }, [_createElementVNode("form", {
              "data-workspace-filter": "",
              role: "search",
              "aria-label": "Buscar inscrições",
              onSubmit: _withModifiers(refreshRecords, ["prevent"])
            }, [_createElementVNode("div", { class: "filter-bar collection-bar" }, [
              _createElementVNode("label", { class: "search-field" }, [_createElementVNode("span", { "aria-hidden": "true" }, [(_openBlock(), _createElementBlock("svg", { class: "ui-icon" }, [_createElementVNode("use", { href: "/ui-icons.svg#search" })]))]), _withDirectives(_createElementVNode("input", {
                type: "search",
                "onUpdate:modelValue": $event => ((state.recordQuery) = $event),
                placeholder: "Buscar aluno, protocolo ou atividade…",
                "aria-label": "Buscar aluno, protocolo, oferta, atividade ou turma"
              }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.recordQuery]])]),
              _createElementVNode("button", {
                type: "button",
                class: "registry-filter-toggle",
                "aria-expanded": state.filtersOpen,
                "aria-controls": workshopId+'-filters',
                onClick: $event => (state.filtersOpen=!state.filtersOpen)
              }, [(_openBlock(), _createElementBlock("svg", {
                class: "ui-icon",
                "aria-hidden": "true"
              }, [_createElementVNode("use", { href: "/ui-icons.svg#sliders" })])), _createTextVNode(" Filtros "), filterCount
                ? (_openBlock(), _createElementBlock("span", {
                    key: 0,
                    class: "badge"
                  }, _toDisplayString(filterCount), 1))
                : _createCommentVNode("", true)], 8, ["aria-expanded", "aria-controls", "onClick"]),
              _createElementVNode("button", {
                class: "btn btn-secondary",
                type: "submit"
              }, "Buscar"),
              _createElementVNode("span", {
                class: "muted small",
                role: "status"
              }, _toDisplayString(filteredRegs.length) + " " + _toDisplayString(filteredRegs.length===1?'inscrição':'inscrições'), 1),
              hasFilters
                ? (_openBlock(), _createElementBlock("button", {
                    key: 0,
                    type: "button",
                    class: "link-button",
                    onClick: clearRecords
                  }, "Limpar filtros", 8, ["onClick"]))
                : _createCommentVNode("", true),
              (can('workshops.enroll'))
                ? (_openBlock(), _createElementBlock("div", {
                    key: 1,
                    class: "actions"
                  }, [(state.offers.length)
                    ? (_openBlock(), _createElementBlock("button", {
                        key: 0,
                        class: "btn btn-primary",
                        type: "button",
                        onClick: openOrder
                      }, "Nova inscrição", 8, ["onClick"]))
                    : (can('workshops.manage') && !state.busy)
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 1,
                          type: "button",
                          class: "btn btn-secondary",
                          onClick: $event => (visitCatalog('offers'))
                        }, "Consultar ofertas e combos", 8, ["onClick"]))
                      : _createCommentVNode("", true)]))
                : _createCommentVNode("", true)
            ]), _createElementVNode("div", {
              id: workshopId+'-filters',
              class: _normalizeClass(["registry-filters collection-filters", {'filters-open':state.filtersOpen}])
            }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Situação"), _withDirectives(_createElementVNode("select", {
              "aria-label": "Situação",
              "onUpdate:modelValue": $event => ((state.filter.status) = $event)
            }, [_createElementVNode("option", { value: "" }, "Todas"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(statuses, (v) => {
              return (_openBlock(), _createElementBlock("option", { key: v }, _toDisplayString(v), 1))
            }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.filter.status]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Solicitações da família"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.pendingOnly) = $event) }, [_createElementVNode("option", { value: false }, "Todas as inscrições", 8, ["value"]), _createElementVNode("option", { value: true }, "Com solicitação pendente", 8, ["value"])], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.pendingOnly]])]), _createElementVNode("details", { class: "collection-more" }, [_createElementVNode("summary", null, "Mais filtros" + _toDisplayString(state.filter.campaign_id||state.filter.offer_id||state.filter.group_id||state.filter.day?' ativos':''), 1), _createElementVNode("div", { class: "collection-extra" }, [
              _createElementVNode("label", { class: "field" }, [_createTextVNode("Campanha"), _withDirectives(_createElementVNode("select", {
                "aria-label": "Campanha",
                "onUpdate:modelValue": $event => ((state.filter.campaign_id) = $event)
              }, [_createElementVNode("option", { value: "" }, "Todas"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('campaigns'), (c) => {
                return (_openBlock(), _createElementBlock("option", {
                  key: c.id,
                  value: c.id
                }, _toDisplayString(c.name), 9, ["value"]))
              }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.filter.campaign_id]])]),
              _createElementVNode("label", { class: "field" }, [_createTextVNode("Oferta"), _withDirectives(_createElementVNode("select", {
                "aria-label": "Oferta",
                "onUpdate:modelValue": $event => ((state.filter.offer_id) = $event)
              }, [_createElementVNode("option", { value: "" }, "Todas"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('offers'), (c) => {
                return (_openBlock(), _createElementBlock("option", {
                  key: c.id,
                  value: c.id
                }, _toDisplayString(c.name), 9, ["value"]))
              }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.filter.offer_id]])]),
              _createElementVNode("label", { class: "field" }, [_createTextVNode("Turma"), _withDirectives(_createElementVNode("select", {
                "aria-label": "Turma",
                "onUpdate:modelValue": $event => ((state.filter.group_id) = $event)
              }, [_createElementVNode("option", { value: "" }, "Todas"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('groups'), (c) => {
                return (_openBlock(), _createElementBlock("option", {
                  key: c.id,
                  value: c.id
                }, _toDisplayString(c.name), 9, ["value"]))
              }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.filter.group_id]])]),
              _createElementVNode("label", { class: "field" }, [_createTextVNode("Data"), _withDirectives(_createElementVNode("input", {
                type: "date",
                "onUpdate:modelValue": $event => ((state.filter.day) = $event)
              }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.filter.day]])]),
              _createElementVNode("button", {
                class: "btn btn-secondary",
                type: "submit"
              }, "Aplicar filtros")
            ])])], 10, ["id"])], 40, ["onSubmit"]), pendingSearch
              ? (_openBlock(), _createElementBlock("p", {
                  key: 0,
                  role: "status",
                  class: "muted small"
                }, "Clique em Buscar para aplicar os novos filtros à lista."))
              : _createCommentVNode("", true), (can('workshops.enroll') && !state.offers.length && !state.busy)
              ? (_openBlock(), _createElementBlock("p", {
                  key: 1,
                  class: "muted small"
                }, "Cadastre uma oferta para liberar a inscrição direta. Não é necessário criar campanha."))
              : _createCommentVNode("", true)], 64))
          : _createCommentVNode("", true),
        (state.tab==='records'||(!guest&&state.tab==='family'&&state.guardianId))
          ? (_openBlock(), _createElementBlock("section", { key: 4 }, [
              (!admin)
                ? (_openBlock(), _createElementBlock("h3", { key: 0 }, "Inscrições"))
                : _createCommentVNode("", true),
              (!state.regs.length && !state.busy && !state.error)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 1,
                    class: "empty-state"
                  }, [_createElementVNode("h4", null, _toDisplayString(admin && state.appliedFilters?'Nenhuma inscrição corresponde aos filtros.':'Nenhuma inscrição cadastrada.'), 1), (admin && !state.appliedFilters)
                    ? (_openBlock(), _createElementBlock("p", { key: 0 }, "As inscrições feitas pelo Gestor e as recebidas online aparecem aqui."))
                    : _createCommentVNode("", true)]))
                : _createCommentVNode("", true),
              (admin && state.regs.length)
                ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [(filteredRegs.length)
                    ? (_openBlock(), _createElementBlock("div", {
                        key: 0,
                        class: "panel table-scroll record-list",
                        tabindex: "0",
                        role: "region",
                        "aria-label": "Lista de inscrições"
                      }, [_createElementVNode("table", null, [_createElementVNode("caption", { class: "sr-only" }, "Inscrições de atividades complementares"), _createElementVNode("thead", null, [_createElementVNode("tr", null, [
                        _createElementVNode("th", { scope: "col" }, "Participante"),
                        _createElementVNode("th", { scope: "col" }, "Oferta e turmas"),
                        _createElementVNode("th", { scope: "col" }, "Situação"),
                        _createElementVNode("th", { scope: "col" }, "Solicitações"),
                        _createElementVNode("th", { scope: "col" }, "Ações")
                      ])]), _createElementVNode("tbody", null, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(pageRows, (r) => {
                        return (_openBlock(), _createElementBlock("tr", { key: r.id }, [
                          _createElementVNode("td", { "data-label": "Participante" }, [_createElementVNode("div", { class: "record-value" }, [_createElementVNode("strong", null, _toDisplayString(r.student), 1), _createElementVNode("small", null, _toDisplayString(r.protocol), 1)])]),
                          _createElementVNode("td", { "data-label": "Oferta e turmas" }, [_createElementVNode("div", { class: "record-value" }, [_createTextVNode(_toDisplayString(r.name), 1), _createElementVNode("small", null, _toDisplayString(r.selected.join(', ')), 1)])]),
                          _createElementVNode("td", { "data-label": "Situação" }, [_createElementVNode("span", { class: "badge" }, _toDisplayString(r.status), 1)]),
                          _createElementVNode("td", { "data-label": "Solicitações" }, [_createElementVNode("span", { class: _normalizeClass({badge:pendingCount(r)}) }, _toDisplayString(pendingCount(r) ? pendingCount(r)+(pendingCount(r)===1?' pendente':' pendentes') : 'Sem pendências'), 3)]),
                          _createElementVNode("td", { "data-label": "Ações" }, [_createElementVNode("button", {
                            type: "button",
                            class: "link-button",
                            onClick: $event => (action(r,'detail'))
                          }, "Ver inscrição", 8, ["onClick"])])
                        ]))
                      }), 128))])])]))
                    : (_openBlock(), _createElementBlock("div", {
                        key: 1,
                        class: "empty-state"
                      }, [_createElementVNode("p", null, _toDisplayString(state.pendingOnly?'Nenhuma solicitação pendente para os filtros selecionados.':'Nenhuma inscrição corresponde à busca.'), 1)]))], 64))
                : _createCommentVNode("", true),
              (!admin)
                ? (_openBlock(true), _createElementBlock(_Fragment, { key: 3 }, _renderList(state.regs, (r) => {
                    return (_openBlock(), _createElementBlock("article", {
                      class: "list-row",
                      key: r.id
                    }, [_createElementVNode("div", null, [
                      _createElementVNode("strong", null, _toDisplayString(r.protocol) + " · " + _toDisplayString(r.name), 1),
                      _createElementVNode("p", null, _toDisplayString(r.status) + " · " + _toDisplayString(r.selected.join(', ')), 1),
                      (r.expires)
                        ? (_openBlock(), _createElementBlock("small", { key: 0 }, "Reserva até " + _toDisplayString(new Date(r.expires).toLocaleString('pt-BR')), 1))
                        : _createCommentVNode("", true),
                      _createElementVNode("details", null, [
                        _createElementVNode("summary", null, "Comprovante da adesão"),
                        _createElementVNode("p", null, _toDisplayString(dayLabel(r.created_at)) + " · " + _toDisplayString(r.source), 1),
                        (r.term)
                          ? (_openBlock(), _createElementBlock("p", { key: 0 }, _toDisplayString(r.term) + " · " + _toDisplayString(r.accepted?'Aceito':'Aguardando aceite'), 1))
                          : _createCommentVNode("", true),
                        (r.price!=null)
                          ? (_openBlock(), _createElementBlock("p", { key: 1 }, _toDisplayString(money(r.price)) + " · " + _toDisplayString(r.frequency), 1))
                          : _createCommentVNode("", true),
                        (r.financial_review)
                          ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Acerto financeiro · " + _toDisplayString(r.financial_review.policy) + " · " + _toDisplayString(r.financial_review.status), 1))
                          : _createCommentVNode("", true),
                        (r.approved_billing!=null)
                          ? (_openBlock(), _createElementBlock("p", { key: 3 }, "Cobrança autorizada posteriormente · " + _toDisplayString(money(r.approved_billing)), 1))
                          : _createCommentVNode("", true),
                        (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(r.bills, (b) => {
                          return (_openBlock(), _createElementBlock("p", null, _toDisplayString(b.period) + " · " + _toDisplayString(money(Number(b.amount)*100)) + " · " + _toDisplayString(dayLabel(b.due)) + " · " + _toDisplayString(b.status), 1))
                        }), 256)),
                        (r.condition)
                          ? (_openBlock(), _createElementBlock("p", { key: 4 }, "Condição aprovada · " + _toDisplayString(r.condition.kind) + " · " + _toDisplayString(dayLabel(r.condition.starts)), 1))
                          : _createCommentVNode("", true)
                      ]),
                      (r.movements?.length)
                        ? (_openBlock(), _createElementBlock("details", { key: 1 }, [_createElementVNode("summary", null, "Histórico da inscrição"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(r.movements, (e) => {
                            return (_openBlock(), _createElementBlock("p", null, _toDisplayString(dayLabel(e.at)) + " · " + _toDisplayString(e.status), 1))
                          }), 256))]))
                        : _createCommentVNode("", true),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(r.requests, (e) => {
                        return (_openBlock(), _createElementBlock("div", { key: e.id }, [_createElementVNode("strong", null, "Pedido de " + _toDisplayString(e.action) + " · " + _toDisplayString(e.status), 1), _createElementVNode("small", null, _toDisplayString(dayLabel(e.at)) + " · " + _toDisplayString(e.reason), 1), (e.decided_at)
                          ? (_openBlock(), _createElementBlock("small", { key: 0 }, "Resposta da Secretaria: " + _toDisplayString(dayLabel(e.decided_at)), 1))
                          : _createCommentVNode("", true)]))
                      }), 128))
                    ]), _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", {
                      type: "button",
                      class: "btn btn-secondary",
                      onClick: $event => (receipt(r))
                    }, "Baixar comprovante", 8, ["onClick"]), (r.changes && r.status!=='cancelada')
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          type: "button",
                          class: "btn btn-secondary",
                          onClick: $event => (action(r,'change'))
                        }, "Solicitar alteração", 8, ["onClick"]))
                      : _createCommentVNode("", true)])]))
                  }), 128))
                : _createCommentVNode("", true)
            ]))
          : _createCommentVNode("", true),
        (!admin && state.action==='change')
          ? (_openBlock(), _createElementBlock("form", {
              key: 5,
              class: "panel form-grid",
              onSubmit: _withModifiers(execute, ["prevent"])
            }, [
              _createElementVNode("h3", { class: "wide" }, _toDisplayString(state.reg.protocol) + " · " + _toDisplayString(state.reg.name), 1),
              _createElementVNode("label", { class: "field" }, [_createTextVNode("Solicitação"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.change) = $event) }, [_createElementVNode("option", null, "troca"), _createElementVNode("option", null, "cancelamento")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.change]])]),
              _createElementVNode("label", { class: "field" }, [_createTextVNode("Motivo"), _withDirectives(_createElementVNode("input", {
                required: "",
                "onUpdate:modelValue": $event => ((state.reason) = $event)
              }, null, 8, ["onUpdate:modelValue"]), [[
                _vModelText,
                state.reason,
                void 0,
                { trim: true }
              ]])]),
              _createElementVNode("button", { class: "btn btn-primary" }, "Registrar"),
              _createElementVNode("button", {
                type: "button",
                class: "btn btn-secondary",
                onClick: $event => (state.action='')
              }, "Fechar", 8, ["onClick"])
            ], 40, ["onSubmit"]))
          : _createCommentVNode("", true),
        (state.tab==='agenda'||(state.tab==='family'&&!guest))
          ? (_openBlock(), _createElementBlock("section", { key: 6 }, [
              _createElementVNode("h3", { class: _normalizeClass({'sr-only':admin}) }, "Agenda de oficinas", 2),
              admin
                ? (_openBlock(), _createElementBlock("form", {
                    key: 0,
                    "data-workspace-filter": "",
                    role: "search",
                    "aria-label": "Consultar agenda",
                    onSubmit: _withModifiers(refreshAgenda, ["prevent"])
                  }, [_createElementVNode("div", { class: "filter-bar collection-bar" }, [
                    _createElementVNode("label", { class: "search-field" }, [(_openBlock(), _createElementBlock("svg", {
                      class: "ui-icon",
                      "aria-hidden": "true"
                    }, [_createElementVNode("use", { href: "/ui-icons.svg#search" })])), _withDirectives(_createElementVNode("input", {
                      type: "search",
                      "onUpdate:modelValue": $event => ((state.agendaQuery) = $event),
                      "aria-label": "Buscar na agenda",
                      placeholder: "Buscar turma, atividade, instrutor ou local…"
                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.agendaQuery]])]),
                    _createElementVNode("span", {
                      class: "muted small",
                      role: "status"
                    }, _toDisplayString(visibleAgenda.length) + " " + _toDisplayString(visibleAgenda.length===1?'encontro':'encontros'), 1),
                    (state.agendaQuery || state.attendanceFilter)
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          type: "button",
                          class: "link-button",
                          onClick: $event => {state.agendaQuery='';state.attendanceFilter=''}
                        }, "Limpar busca", 8, ["onClick"]))
                      : _createCommentVNode("", true),
                    (can('workshops.manage'))
                      ? (_openBlock(), _createElementBlock("div", {
                          key: 1,
                          class: "actions"
                        }, [_createElementVNode("button", {
                          type: "button",
                          class: "btn btn-secondary",
                          onClick: $event => (visitCatalog('groups'))
                        }, "Consultar turmas", 8, ["onClick"])]))
                      : _createCommentVNode("", true)
                  ]), _createElementVNode("div", { class: "registry-filters collection-filters filters-open" }, [
                    _createElementVNode("label", { class: "field" }, [_createTextVNode("De"), _withDirectives(_createElementVNode("input", {
                      type: "date",
                      required: "",
                      max: state.last,
                      "onUpdate:modelValue": $event => ((state.first) = $event)
                    }, null, 8, ["max", "onUpdate:modelValue"]), [[_vModelText, state.first]])]),
                    _createElementVNode("label", { class: "field" }, [_createTextVNode("Até"), _withDirectives(_createElementVNode("input", {
                      type: "date",
                      required: "",
                      min: state.first,
                      "onUpdate:modelValue": $event => ((state.last) = $event)
                    }, null, 8, ["min", "onUpdate:modelValue"]), [[_vModelText, state.last]])]),
                    _createElementVNode("label", { class: "field" }, [_createTextVNode("Chamada"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.attendanceFilter) = $event) }, [
                      _createElementVNode("option", { value: "" }, "Todos os encontros"),
                      _createElementVNode("option", { value: "pending" }, "Pendente"),
                      _createElementVNode("option", { value: "complete" }, "Concluída"),
                      _createElementVNode("option", { value: "empty" }, "Sem confirmados")
                    ], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.attendanceFilter]])]),
                    _createElementVNode("button", {
                      type: "submit",
                      class: "btn btn-primary"
                    }, "Consultar agenda")
                  ])], 40, ["onSubmit"]))
                : teacher
                  ? (_openBlock(), _createElementBlock("form", {
                      key: 1,
                      class: "filter-bar workshop-search-bar",
                      role: "search",
                      "aria-label": "Consultar agenda",
                      onSubmit: _withModifiers(refreshAgenda, ["prevent"])
                    }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("De"), _withDirectives(_createElementVNode("input", {
                      type: "date",
                      required: "",
                      "onUpdate:modelValue": $event => ((state.first) = $event)
                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.first]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Até"), _withDirectives(_createElementVNode("input", {
                      type: "date",
                      required: "",
                      min: state.first,
                      "onUpdate:modelValue": $event => ((state.last) = $event)
                    }, null, 8, ["min", "onUpdate:modelValue"]), [[_vModelText, state.last]])]), _createElementVNode("button", { class: "btn btn-secondary" }, "Consultar agenda")], 40, ["onSubmit"]))
                  : _createCommentVNode("", true),
              (admin && pendingSearch)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 2,
                    class: "muted small",
                    role: "status"
                  }, "Clique em Consultar agenda para atualizar o período exibido."))
                : _createCommentVNode("", true),
              (!state.agenda.length && !state.busy && !state.error)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 3,
                    class: "empty-state"
                  }, [_createElementVNode("h4", null, "Nenhuma aula para esta seleção."), admin
                    ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Confira o período consultado e o calendário da turma."))
                    : _createCommentVNode("", true)]))
                : _createCommentVNode("", true),
              (state.agenda.length && !visibleAgenda.length)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 4,
                    class: "empty-state"
                  }, [_createElementVNode("p", null, "Nenhuma aula corresponde à busca.")]))
                : _createCommentVNode("", true),
              (admin && visibleAgenda.length)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 5,
                    class: "panel table-scroll record-list",
                    tabindex: "0",
                    role: "region",
                    "aria-label": "Agenda de oficinas"
                  }, [_createElementVNode("table", null, [_createElementVNode("caption", { class: "sr-only" }, "Encontros das turmas"), _createElementVNode("thead", null, [_createElementVNode("tr", null, [
                    _createElementVNode("th", { scope: "col" }, "Data e horário"),
                    _createElementVNode("th", { scope: "col" }, "Turma e local"),
                    _createElementVNode("th", { scope: "col" }, "Instrutores"),
                    _createElementVNode("th", { scope: "col" }, "Ocupação"),
                    _createElementVNode("th", { scope: "col" }, "Chamada"),
                    _createElementVNode("th", { scope: "col" }, "Ações")
                  ])]), _createElementVNode("tbody", null, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(pageRows, (a) => {
                    return (_openBlock(), _createElementBlock("tr", { key: a.id }, [
                      _createElementVNode("td", { "data-label": "Data e horário" }, [_createElementVNode("div", { class: "record-value" }, [_createElementVNode("strong", null, _toDisplayString(dayLabel(a.day)), 1), _createElementVNode("small", null, _toDisplayString(a.begin.slice(0,5)) + " – " + _toDisplayString(a.finish.slice(0,5)), 1)])]),
                      _createElementVNode("td", { "data-label": "Turma e local" }, [_createElementVNode("div", { class: "record-value" }, [_createElementVNode("strong", null, _toDisplayString(a.name), 1), _createElementVNode("small", null, _toDisplayString([groupActivity(a.group_id),a.location].filter(Boolean).join(' · ')), 1), (a.notice)
                        ? (_openBlock(), _createElementBlock("small", { key: 0 }, _toDisplayString(a.notice), 1))
                        : _createCommentVNode("", true)])]),
                      _createElementVNode("td", { "data-label": "Instrutores" }, _toDisplayString(a.instructors.join(', ') || 'A definir'), 1),
                      _createElementVNode("td", { "data-label": "Ocupação" }, _toDisplayString(a.occupied) + " / " + _toDisplayString(a.capacity), 1),
                      _createElementVNode("td", { "data-label": "Chamada" }, [_createElementVNode("span", { class: _normalizeClass(["badge", attendanceState(a)]) }, _toDisplayString(a.marked) + " / " + _toDisplayString(a.confirmed), 3), _createElementVNode("small", null, _toDisplayString(({pending:'Pendente',complete:'Concluída',empty:'Sem confirmados'})[attendanceState(a)]), 1)]),
                      _createElementVNode("td", { "data-label": "Ações" }, [_createElementVNode("button", {
                        type: "button",
                        class: "link-button",
                        onClick: $event => (openLesson(a))
                      }, "Ver chamada", 8, ["onClick"])])
                    ]))
                  }), 128))])])]))
                : _createCommentVNode("", true),
              (!admin)
                ? (_openBlock(), _createElementBlock(_Fragment, { key: 6 }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(visibleAgenda, (a) => {
                    return (_openBlock(), _createElementBlock("article", {
                      class: "list-row",
                      key: a.id
                    }, [_createElementVNode("div", null, [
                      _createElementVNode("strong", null, _toDisplayString(dayLabel(a.day)) + " · " + _toDisplayString(a.name), 1),
                      _createElementVNode("p", null, _toDisplayString(a.begin.slice(0,5)) + " – " + _toDisplayString(a.finish.slice(0,5)) + " · " + _toDisplayString(a.location), 1),
                      _createElementVNode("small", null, _toDisplayString(a.instructors.join(', ')||'Instrutor a definir'), 1),
                      (a.notice)
                        ? (_openBlock(), _createElementBlock("p", { key: 0 }, _toDisplayString(a.notice), 1))
                        : _createCommentVNode("", true),
                      (a.presence)
                        ? (_openBlock(), _createElementBlock("p", { key: 1 }, _toDisplayString(a.presence) + " · " + _toDisplayString(a.note), 1))
                        : _createCommentVNode("", true),
                      (a.capacity)
                        ? (_openBlock(), _createElementBlock("p", { key: 2 }, _toDisplayString(a.occupied) + " / " + _toDisplayString(a.capacity) + " vagas · Chamada " + _toDisplayString(a.marked) + " / " + _toDisplayString(a.confirmed), 1))
                        : _createCommentVNode("", true)
                    ]), (admin||teacher)
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          class: "btn btn-secondary",
                          onClick: $event => (openLesson(a))
                        }, "Ver chamada", 8, ["onClick"]))
                      : _createCommentVNode("", true)]))
                  }), 128)), (state.lesson)
                    ? (_openBlock(), _createElementBlock("section", { key: 0 }, [_createElementVNode("h3", null, "Chamada · " + _toDisplayString(state.lesson.name) + " · " + _toDisplayString(dayLabel(state.lesson.day)), 1), (!state.roster.length)
                        ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Nenhum participante confirmado."))
                        : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.roster, (r) => {
                        return (_openBlock(), _createElementBlock("form", {
                          class: "form-grid",
                          onSubmit: _withModifiers($event => (saveMark(r)), ["prevent"])
                        }, [
                          _createElementVNode("strong", null, _toDisplayString(r.name), 1),
                          (r.history.length)
                            ? (_openBlock(), _createElementBlock("details", { key: 0 }, [_createElementVNode("summary", null, "Histórico da chamada"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(r.history, (h) => {
                                return (_openBlock(), _createElementBlock("p", null, _toDisplayString(dayLabel(h.at)) + " · " + _toDisplayString(h.author) + " · " + _toDisplayString(h.mark) + " " + _toDisplayString(h.note), 1))
                              }), 256))]))
                            : _createCommentVNode("", true),
                          _createElementVNode("label", { class: "field" }, [_createTextVNode("Frequência"), _withDirectives(_createElementVNode("select", {
                            "aria-label": "Frequência",
                            required: "",
                            "onUpdate:modelValue": $event => ((r.mark) = $event)
                          }, [_createElementVNode("option", { value: "" }, "Pendente"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['presente','falta','justificada'], (v) => {
                            return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                          }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, r.mark]])]),
                          _createElementVNode("label", { class: "field" }, [_createTextVNode("Observação"), _withDirectives(_createElementVNode("textarea", {
                            maxlength: "1000",
                            "onUpdate:modelValue": $event => ((r.note) = $event)
                          }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, r.note]])]),
                          _createElementVNode("label", { class: "field" }, [_createTextVNode("Entrada"), _withDirectives(_createElementVNode("input", {
                            type: "time",
                            "onUpdate:modelValue": $event => ((r.arrived) = $event)
                          }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, r.arrived]])]),
                          _createElementVNode("label", { class: "field" }, [_createTextVNode("Saída"), _withDirectives(_createElementVNode("input", {
                            type: "time",
                            "onUpdate:modelValue": $event => ((r.departed) = $event)
                          }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, r.departed]])]),
                          (r.editable && (teacher||can('workshops.enroll')))
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 1,
                                class: "btn btn-primary"
                              }, "Registrar chamada"))
                            : _createCommentVNode("", true)
                        ], 40, ["onSubmit"]))
                      }), 256))]))
                    : _createCommentVNode("", true)], 64))
                : _createCommentVNode("", true)
            ]))
          : _createCommentVNode("", true),
        (admin && resultRows.length)
          ? (_openBlock(), _createElementBlock("div", {
              key: 7,
              class: "pagination"
            }, [_createElementVNode("span", { role: "status" }, _toDisplayString(resultRows.length) + " " + _toDisplayString(resultRows.length===1?'registro':'registros') + " · Página " + _toDisplayString(state.page) + " de " + _toDisplayString(pages), 1), _createElementVNode("div", null, [_createElementVNode("button", {
              type: "button",
              class: "btn btn-secondary small-button",
              disabled: state.page<=1,
              onClick: $event => (state.page--)
            }, "Anterior", 8, ["disabled", "onClick"]), _createElementVNode("button", {
              type: "button",
              class: "btn btn-secondary small-button",
              disabled: state.page>=pages,
              onClick: $event => (state.page++)
            }, "Próxima", 8, ["disabled", "onClick"])])]))
          : _createCommentVNode("", true)
      ], 8, ["disabled"])], 8, ["id", "role", "aria-labelledby", "tabindex"]),
      admin
        ? (_openBlock(), _createBlock(_Teleport, {
            key: 3,
            to: dialogTarget
          }, [(dialogTitle())
            ? (_openBlock(), _createElementBlock("div", {
                key: 0,
                class: "modal-backdrop"
              }, [_createElementVNode("section", {
                class: _normalizeClass(["modal modal-workshop", {'modal-wide':state.orderOpen || state.lesson || state.preview || steps.length}]),
                role: "dialog",
                "aria-modal": "true",
                "aria-label": dialogTitle(),
                "aria-busy": state.busy,
                "data-inline-discard": ""
              }, [_createElementVNode("header", { class: "modal-header" }, [_createElementVNode("div", null, [_createElementVNode("p", { class: "eyebrow" }, "Atividades Complementares"), _createElementVNode("h2", { "data-dialog-title": "" }, _toDisplayString(dialogTitle()), 1)]), _createElementVNode("button", {
                class: "icon-button",
                type: "button",
                "data-dialog-close": "",
                "aria-label": "Fechar",
                disabled: state.busy,
                onClick: closeDialog
              }, "×", 8, ["disabled", "onClick"])]), _createElementVNode("form", {
                class: "modal-form",
                onInvalidCapture: revealInvalid,
                onSubmit: _withModifiers(submitDialog, ["prevent"])
              }, [_createElementVNode("div", { class: _normalizeClass(["modal-workspace", {sectioned:steps.length>0}]) }, [(steps.length)
                ? (_openBlock(), _createElementBlock("nav", {
                    key: 0,
                    class: "form-section-nav",
                    "aria-label": "Seções do cadastro"
                  }, [_createElementVNode("div", { class: "form-profile" }, [_createElementVNode("strong", null, _toDisplayString(state.form.name || sections[state.kind].create), 1), _createElementVNode("small", null, _toDisplayString(kinds[state.kind]), 1)]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(steps, (label, i) => {
                    return (_openBlock(), _createElementBlock("button", {
                      key: label,
                      type: "button",
                      class: _normalizeClass({active:i===state.step}),
                      "aria-current": i===state.step?'step':undefined,
                      disabled: state.busy,
                      onClick: $event => (changeStep(i,$event))
                    }, [_createElementVNode("span", { "aria-hidden": "true" }, _toDisplayString(String(i+1).padStart(2,'0')), 1), _createTextVNode(_toDisplayString(label), 1), _createElementVNode("i", { "aria-hidden": "true" }, "›")], 10, ["aria-current", "disabled", "onClick"]))
                  }), 128)), _createElementVNode("p", { class: "small muted" }, "Salve o cadastro para confirmar as alterações em todas as seções.")]))
                : _createCommentVNode("", true), _createElementVNode("div", { class: "modal-body" }, [(state.error)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 0,
                    class: "alert error",
                    role: "alert"
                  }, _toDisplayString(state.error), 1))
                : _createCommentVNode("", true), (state.notice)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 1,
                    class: "alert success",
                    role: "status"
                  }, _toDisplayString(state.notice), 1))
                : _createCommentVNode("", true), _createElementVNode("fieldset", {
                class: "dialog-fields form-grid",
                disabled: state.busy
              }, [(state.lesson)
                ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("div", { class: "wide workshop-heading" }, [_createElementVNode("div", null, [_createElementVNode("h3", null, _toDisplayString(state.lesson.begin.slice(0,5)) + " – " + _toDisplayString(state.lesson.finish.slice(0,5)) + " · " + _toDisplayString(state.lesson.location), 1), _createElementVNode("p", null, "Frequência registrada para " + _toDisplayString(state.lesson.marked) + " de " + _toDisplayString(state.lesson.confirmed), 1)]), (state.roster.length)
                    ? (_openBlock(), _createElementBlock("label", {
                        key: 0,
                        class: "field"
                      }, [_createTextVNode("Buscar participante"), _withDirectives(_createElementVNode("input", {
                        type: "search",
                        "onUpdate:modelValue": $event => ((state.rosterQuery) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.rosterQuery]])]))
                    : _createCommentVNode("", true)]), (!state.roster.length)
                    ? (_openBlock(), _createElementBlock("p", {
                        key: 0,
                        class: "wide"
                      }, "Nenhum participante confirmado."))
                    : (!rosterRows.length)
                      ? (_openBlock(), _createElementBlock("p", {
                          key: 1,
                          class: "wide"
                        }, "Nenhum participante corresponde à busca."))
                      : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(rosterRows, (r) => {
                    return (_openBlock(), _createElementBlock("article", {
                      class: "wide workshop-attendance",
                      key: r.registration_id
                    }, [_createElementVNode("div", { class: "workshop-heading" }, [_createElementVNode("strong", null, _toDisplayString(r.name), 1), (markDirty(r))
                      ? (_openBlock(), _createElementBlock("small", { key: 0 }, "Alteração pendente"))
                      : (!r.editable || !can('workshops.enroll'))
                        ? (_openBlock(), _createElementBlock("small", { key: 1 }, "Somente leitura"))
                        : _createCommentVNode("", true)]), _createElementVNode("fieldset", {
                      class: "dialog-fields workshop-mark",
                      disabled: !r.editable || !can('workshops.enroll')
                    }, [
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Frequência"), _withDirectives(_createElementVNode("select", {
                        "aria-label": "Frequência",
                        "onUpdate:modelValue": $event => ((r.mark) = $event)
                      }, [_createElementVNode("option", { value: "" }, "Pendente"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['presente','falta','justificada'], (v) => {
                        return (_openBlock(), _createElementBlock("option", { key: v }, _toDisplayString(v), 1))
                      }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, r.mark]])]),
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Entrada"), _withDirectives(_createElementVNode("input", {
                        type: "time",
                        "onUpdate:modelValue": $event => ((r.arrived) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, r.arrived]])]),
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Saída"), _withDirectives(_createElementVNode("input", {
                        type: "time",
                        "onUpdate:modelValue": $event => ((r.departed) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, r.departed]])]),
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Observação"), _withDirectives(_createElementVNode("textarea", {
                        rows: "1",
                        maxlength: "1000",
                        "onUpdate:modelValue": $event => ((r.note) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, r.note]])]),
                      (r.editable && can('workshops.enroll'))
                        ? (_openBlock(), _createElementBlock("button", {
                            key: 0,
                            type: "button",
                            disabled: !r.mark || !markDirty(r),
                            class: "btn btn-secondary",
                            onClick: $event => (saveMark(r))
                          }, "Registrar chamada", 8, ["disabled", "onClick"]))
                        : _createCommentVNode("", true)
                    ], 8, ["disabled"]), (r.history.length)
                      ? (_openBlock(), _createElementBlock("details", { key: 0 }, [_createElementVNode("summary", null, "Histórico da chamada"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(r.history, (h) => {
                          return (_openBlock(), _createElementBlock("p", null, _toDisplayString(dayLabel(h.at)) + " · " + _toDisplayString(h.author) + " · " + _toDisplayString(h.mark) + " " + _toDisplayString(h.note), 1))
                        }), 256))]))
                      : _createCommentVNode("", true)]))
                  }), 128))], 64))
                : (state.preview)
                  ? (_openBlock(), _createElementBlock("article", {
                      key: 1,
                      class: "wide workshop-preview"
                    }, [
                      _createElementVNode("p", null, _toDisplayString(state.preview.description), 1),
                      (state.preview.poster)
                        ? (_openBlock(), _createElementBlock("a", {
                            key: 0,
                            href: state.preview.poster,
                            target: "_blank",
                            rel: "noopener"
                          }, "Ver cartaz externo", 8, ["href"]))
                        : _createCommentVNode("", true),
                      (state.preview.image)
                        ? (_openBlock(), _createElementBlock("img", {
                            key: 1,
                            src: state.preview.image,
                            alt: "Cartaz da campanha",
                            style: {"max-width":"100%"}
                          }, null, 8, ["src"]))
                        : _createCommentVNode("", true),
                      _createElementVNode("p", null, _toDisplayString(dayLabel(state.preview.starts)) + " a " + _toDisplayString(dayLabel(state.preview.ends)), 1),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.preview.offers, (o) => {
                        return (_openBlock(), _createElementBlock("details", null, [
                          _createElementVNode("summary", null, _toDisplayString(o.name), 1),
                          _createElementVNode("p", null, _toDisplayString(o.public_text), 1),
                          (o.price!=null)
                            ? (_openBlock(), _createElementBlock("p", { key: 0 }, _toDisplayString(money(o.price)) + " · " + _toDisplayString(o.frequency), 1))
                            : _createCommentVNode("", true),
                          (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(o.groups, (g) => {
                            return (_openBlock(), _createElementBlock("p", null, _toDisplayString(g.name) + " · " + _toDisplayString(g.minimum) + " a " + _toDisplayString(g.maximum) + " · " + _toDisplayString(g.options.map(x=>x.name).join(', ')), 1))
                          }), 256)),
                          _createElementVNode("p", null, _toDisplayString(o.term), 1)
                        ]))
                      }), 256))
                    ]))
                  : (state.orderOpen)
                    ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [(!admin || !state.confirmReview)
                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                            admin
                              ? (_openBlock(), _createElementBlock("h3", {
                                  key: 0,
                                  class: "wide"
                                }, "Origem da inscrição"))
                              : _createCommentVNode("", true),
                            admin
                              ? (_openBlock(), _createElementBlock("label", {
                                  key: 1,
                                  class: "field"
                                }, [_createTextVNode("Campanha"), _withDirectives(_createElementVNode("select", {
                                  "aria-label": "Campanha",
                                  "onUpdate:modelValue": $event => ((state.campaignId) = $event),
                                  onChange: $event => {state.offerId='';resetOrder()}
                                }, [_createElementVNode("option", { value: "" }, "Balcão sem campanha"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('campaigns'), (c) => {
                                  return (_openBlock(), _createElementBlock("option", { value: c.id }, _toDisplayString(c.name), 9, ["value"]))
                                }), 256))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.campaignId]])]))
                              : _createCommentVNode("", true),
                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Oferta"), _withDirectives(_createElementVNode("select", {
                              "aria-label": "Oferta",
                              required: "",
                              "onUpdate:modelValue": $event => ((state.offerId) = $event),
                              onChange: $event => (resetOrder())
                            }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(availableOffers(), (o) => {
                              return (_openBlock(), _createElementBlock("option", { value: o.id }, _toDisplayString(o.name), 9, ["value"]))
                            }), 256))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.offerId]])]),
                            (admin && !availableOffers().length)
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 2,
                                  class: "wide alert info"
                                }, _toDisplayString(state.campaignId ? 'Esta campanha ainda não tem ofertas.' : 'Cadastre uma oferta antes de registrar uma inscrição.'), 1))
                              : _createCommentVNode("", true),
                            (selectedOffer())
                              ? (_openBlock(), _createElementBlock(_Fragment, { key: 3 }, [
                                  (selectedOffer().public_text)
                                    ? (_openBlock(), _createElementBlock("p", {
                                        key: 0,
                                        class: "wide"
                                      }, _toDisplayString(selectedOffer().public_text), 1))
                                    : _createCommentVNode("", true),
                                  (selectedOffer().price!=null)
                                    ? (_openBlock(), _createElementBlock("p", { key: 1 }, _toDisplayString(money(selectedOffer().price)) + " " + _toDisplayString(selectedOffer().per_activity?'por oficina':'') + " · " + _toDisplayString(selectedOffer().frequency), 1))
                                    : _createCommentVNode("", true),
                                  admin
                                    ? (_openBlock(), _createElementBlock("h3", {
                                        key: 2,
                                        class: "wide"
                                      }, "Participante"))
                                    : _createCommentVNode("", true),
                                  (admin && selectedOffer().audience==='aberto')
                                    ? (_openBlock(), _createElementBlock("label", { key: 3 }, [_withDirectives(_createElementVNode("input", {
                                        type: "checkbox",
                                        "onUpdate:modelValue": $event => ((state.external) = $event),
                                        onChange: $event => (state.accepted=false)
                                      }, null, 40, ["onUpdate:modelValue", "onChange"]), [[_vModelCheckbox, state.external]]), _createTextVNode("Participante externo")]))
                                    : _createCommentVNode("", true),
                                  (guest||state.external)
                                    ? (_openBlock(), _createElementBlock(_Fragment, { key: 4 }, [
                                        _createElementVNode("label", { class: "field" }, [_createTextVNode("Nome do participante"), _withDirectives(_createElementVNode("input", {
                                          required: "",
                                          "onUpdate:modelValue": $event => ((state.person.name) = $event)
                                        }, null, 8, ["onUpdate:modelValue"]), [[
                                          _vModelText,
                                          state.person.name,
                                          void 0,
                                          { trim: true }
                                        ]])]),
                                        _createElementVNode("label", { class: "field" }, [_createTextVNode("Nascimento"), _withDirectives(_createElementVNode("input", {
                                          required: "",
                                          type: "date",
                                          "onUpdate:modelValue": $event => ((state.person.birth_date) = $event)
                                        }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.person.birth_date]])]),
                                        _createElementVNode("label", { class: "field" }, [_createTextVNode("Responsável"), _withDirectives(_createElementVNode("input", {
                                          required: "",
                                          "onUpdate:modelValue": $event => ((state.person.guardian) = $event)
                                        }, null, 8, ["onUpdate:modelValue"]), [[
                                          _vModelText,
                                          state.person.guardian,
                                          void 0,
                                          { trim: true }
                                        ]])]),
                                        _createElementVNode("label", { class: "field" }, [_createTextVNode("Contato do responsável"), _withDirectives(_createElementVNode("input", {
                                          required: "",
                                          "onUpdate:modelValue": $event => ((state.person.contact) = $event)
                                        }, null, 8, ["onUpdate:modelValue"]), [[
                                          _vModelText,
                                          state.person.contact,
                                          void 0,
                                          { trim: true }
                                        ]])])
                                      ], 64))
                                    : admin
                                      ? (_openBlock(), _createElementBlock(_Fragment, { key: 5 }, [_createElementVNode("div", { class: "wide workshop-lookup" }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Buscar aluno"), _withDirectives(_createElementVNode("input", {
                                          type: "search",
                                          "onUpdate:modelValue": $event => ((state.studentSearch) = $event),
                                          onKeydown: _withKeys(_withModifiers(findStudents, ["prevent"]), ["enter"])
                                        }, null, 40, ["onUpdate:modelValue", "onKeydown"]), [[_vModelText, state.studentSearch]])]), _createElementVNode("button", {
                                          type: "button",
                                          class: "btn btn-secondary",
                                          onClick: findStudents
                                        }, "Buscar aluno", 8, ["onClick"])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Aluno"), _withDirectives(_createElementVNode("select", {
                                          "aria-label": "Aluno",
                                          required: "",
                                          "onUpdate:modelValue": $event => ((state.studentId) = $event),
                                          onChange: studentChanged
                                        }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.students, (a) => {
                                          return (_openBlock(), _createElementBlock("option", { value: a.id }, _toDisplayString(a.person.name) + " · " + _toDisplayString(a.number), 9, ["value"]))
                                        }), 256))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.studentId]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Responsável vinculado"), _withDirectives(_createElementVNode("select", {
                                          "aria-label": "Responsável vinculado",
                                          required: "",
                                          "onUpdate:modelValue": $event => ((state.guardianId) = $event)
                                        }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.guardians, (g) => {
                                          return (_openBlock(), _createElementBlock("option", { value: g.person_id }, _toDisplayString(g.person.name), 9, ["value"]))
                                        }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.guardianId]])])], 64))
                                      : _createCommentVNode("", true),
                                  admin
                                    ? (_openBlock(), _createElementBlock("h3", {
                                        key: 6,
                                        class: "wide"
                                      }, "Turmas e condições"))
                                    : _createCommentVNode("", true),
                                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(selectedOffer().groups, (g) => {
                                    return (_openBlock(), _createElementBlock("fieldset", { class: "wide" }, [_createElementVNode("legend", null, _toDisplayString(g.name) + " · " + _toDisplayString(g.minimum===g.options.length?'Incluso':g.minimum+' a '+g.maximum+' escolhas'), 1), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(g.options, (o) => {
                                      return (_openBlock(), _createElementBlock("label", { class: "list-row" }, [_createElementVNode("span", null, [_withDirectives(_createElementVNode("input", {
                                        type: "checkbox",
                                        "onUpdate:modelValue": $event => ((state.selected) = $event),
                                        value: o.id,
                                        disabled: g.minimum===g.options.length||state.confirmReview,
                                        onChange: $event => (state.day='')
                                      }, null, 40, ["onUpdate:modelValue", "value", "disabled", "onChange"]), [[_vModelCheckbox, state.selected]]), _createTextVNode(" " + _toDisplayString(o.name), 1)]), _createElementVNode("small", null, _toDisplayString(o.begin.slice(0,5)) + " – " + _toDisplayString(o.finish.slice(0,5)) + " · " + _toDisplayString(o.location), 1)]))
                                    }), 256))]))
                                  }), 256)),
                                  (selectedOffer().kind==='diária')
                                    ? (_openBlock(), _createElementBlock("label", {
                                        key: 7,
                                        class: "field"
                                      }, [_createTextVNode("Data"), _withDirectives(_createElementVNode("select", {
                                        required: "",
                                        "onUpdate:modelValue": $event => ((state.day) = $event)
                                      }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(dates(), (d) => {
                                        return (_openBlock(), _createElementBlock("option", { value: d }, _toDisplayString(dayLabel(d)), 9, ["value"]))
                                      }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.day]])]))
                                    : _createCommentVNode("", true),
                                  (selectedOffer().cancellation_policy)
                                    ? (_openBlock(), _createElementBlock("p", {
                                        key: 8,
                                        class: "wide"
                                      }, _toDisplayString(selectedOffer().cancellation_policy), 1))
                                    : _createCommentVNode("", true),
                                  (selectedOffer().term)
                                    ? (_openBlock(), _createElementBlock("div", {
                                        key: 9,
                                        class: "wide"
                                      }, [_createElementVNode("p", null, _toDisplayString(selectedOffer().term), 1), _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                        required: "",
                                        type: "checkbox",
                                        "onUpdate:modelValue": $event => ((state.accepted) = $event)
                                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.accepted]]), _createTextVNode("Li e aceito o termo da oferta.")])]))
                                    : _createCommentVNode("", true)
                                ], 64))
                              : _createCommentVNode("", true)
                          ], 64))
                        : _createCommentVNode("", true), (selectedOffer() && state.confirmReview)
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 1,
                            class: "wide workshop-review"
                          }, [
                            _createElementVNode("h4", null, "Resumo do pedido"),
                            admin
                              ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("p", null, [_createElementVNode("strong", null, "Participante"), _createTextVNode(" " + _toDisplayString(state.external?state.person.name:state.students.find(s=>s.id===state.studentId)?.person.name), 1)]), _createElementVNode("p", null, [_createElementVNode("strong", null, "Responsável"), _createTextVNode(" " + _toDisplayString(state.external?state.person.guardian:state.guardians.find(g=>g.person_id===state.guardianId)?.person.name), 1)]), _createElementVNode("p", null, [_createElementVNode("strong", null, "Origem"), _createTextVNode(" " + _toDisplayString(list('campaigns').find(c=>c.id===state.campaignId)?.name || 'Balcão sem campanha'), 1)])], 64))
                              : _createCommentVNode("", true),
                            _createElementVNode("p", null, [_createElementVNode("strong", null, "Oferta"), _createTextVNode(" " + _toDisplayString(selectedOffer().name), 1)]),
                            _createElementVNode("p", null, [_createElementVNode("strong", null, "Turmas"), _createTextVNode(" " + _toDisplayString(selectedGroups().map(g=>g.name).join(', ')) + " " + _toDisplayString(dayLabel(state.day)), 1)]),
                            (selectedOffer().price!=null)
                              ? (_openBlock(), _createElementBlock("p", { key: 1 }, "Total " + _toDisplayString(money(selectedOffer().price*(selectedOffer().per_activity?state.selected.length:1))) + " · " + _toDisplayString(selectedOffer().frequency), 1))
                              : _createCommentVNode("", true),
                            (admin && selectedOffer().term && state.accepted)
                              ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Termo da oferta aceito."))
                              : _createCommentVNode("", true),
                            _createElementVNode("button", {
                              type: "button",
                              class: "btn btn-secondary",
                              onClick: $event => (state.confirmReview=false)
                            }, "Rever escolhas", 8, ["onClick"])
                          ]))
                        : _createCommentVNode("", true)], 64))
                    : (state.form)
                      ? (_openBlock(), _createElementBlock(_Fragment, { key: 3 }, [
                          _withDirectives(_createElementVNode("section", {
                            class: "wide form-grid workshop-step",
                            "data-workshop-step": "0"
                          }, [
                            (steps.length)
                              ? (_openBlock(), _createElementBlock("h3", {
                                  key: 0,
                                  class: "wide"
                                }, _toDisplayString(steps[0]), 1))
                              : _createCommentVNode("", true),
                            _createElementVNode("p", { class: "wide muted" }, _toDisplayString(sections[state.kind].guidance), 1),
                            _createElementVNode("label", { class: _normalizeClass(["field", {wide:!['offers','spaces'].includes(state.kind)}]) }, [_createTextVNode("Nome"), _withDirectives(_createElementVNode("input", {
                              required: "",
                              "onUpdate:modelValue": $event => ((state.form.name) = $event),
                              maxlength: "160"
                            }, null, 8, ["onUpdate:modelValue"]), [[
                              _vModelText,
                              state.form.name,
                              void 0,
                              { trim: true }
                            ]])], 2),
                            (state.kind==='activities')
                              ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Tipo"), _withDirectives(_createElementVNode("select", {
                                  "aria-label": "Tipo",
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.form.type_id) = $event)
                                }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('types'), (r) => {
                                  return (_openBlock(), _createElementBlock("option", { value: r.id }, _toDisplayString(r.name), 9, ["value"]))
                                }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.type_id]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Programa"), _withDirectives(_createElementVNode("select", {
                                  "aria-label": "Programa",
                                  "onUpdate:modelValue": $event => ((state.form.program_id) = $event)
                                }, [_createElementVNode("option", { value: null }, "Sem programa", 8, ["value"]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('programs'), (r) => {
                                  return (_openBlock(), _createElementBlock("option", { value: r.id }, _toDisplayString(r.name), 9, ["value"]))
                                }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.program_id]])])], 64))
                              : _createCommentVNode("", true),
                            (state.kind==='offers')
                              ? (_openBlock(), _createElementBlock("label", {
                                  key: 2,
                                  class: "field"
                                }, [_createTextVNode("Formato "), _withDirectives(_createElementVNode("select", {
                                  "aria-label": "Formato",
                                  "onUpdate:modelValue": $event => ((state.form.kind) = $event),
                                  onChange: $event => (['combo','diária'].includes(state.form.kind) && (state.form.per_activity=false))
                                }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(offerFormats, (label, value) => {
                                  return (_openBlock(), _createElementBlock("option", {
                                    key: value,
                                    value: value
                                  }, _toDisplayString(label), 9, ["value"]))
                                }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.form.kind]])]))
                              : _createCommentVNode("", true),
                            (state.kind==='groups')
                              ? (_openBlock(), _createElementBlock("label", {
                                  key: 3,
                                  class: "field"
                                }, [_createTextVNode("Atividade"), _withDirectives(_createElementVNode("select", {
                                  "aria-label": "Atividade",
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.form.activity_id) = $event)
                                }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('activities'), (r) => {
                                  return (_openBlock(), _createElementBlock("option", { value: r.id }, _toDisplayString(r.name), 9, ["value"]))
                                }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.activity_id]])]))
                              : _createCommentVNode("", true),
                            (['spaces','groups'].includes(state.kind))
                              ? (_openBlock(), _createElementBlock("label", {
                                  key: 4,
                                  class: "field"
                                }, [_createTextVNode("Capacidade"), _withDirectives(_createElementVNode("input", {
                                  type: "number",
                                  min: "1",
                                  max: "100000",
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.form.capacity) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[
                                  _vModelText,
                                  state.form.capacity,
                                  void 0,
                                  { number: true }
                                ]])]))
                              : _createCommentVNode("", true),
                            (['groups','offers','campaigns'].includes(state.kind))
                              ? (_openBlock(), _createElementBlock(_Fragment, { key: 5 }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Início da vigência"), _withDirectives(_createElementVNode("input", {
                                  type: "date",
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.form.starts) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.starts]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Fim da vigência"), _withDirectives(_createElementVNode("input", {
                                  type: "date",
                                  required: "",
                                  min: state.form.starts,
                                  "onUpdate:modelValue": $event => ((state.form.ends) = $event)
                                }, null, 8, ["min", "onUpdate:modelValue"]), [[_vModelText, state.form.ends]])])], 64))
                              : _createCommentVNode("", true),
                            (state.kind==='groups')
                              ? (_openBlock(), _createElementBlock(_Fragment, { key: 6 }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Local"), _withDirectives(_createElementVNode("input", {
                                  required: "",
                                  "onUpdate:modelValue": $event => ((state.form.location) = $event),
                                  maxlength: "160"
                                }, null, 8, ["onUpdate:modelValue"]), [[
                                  _vModelText,
                                  state.form.location,
                                  void 0,
                                  { trim: true }
                                ]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Espaço com limite compartilhado"), _withDirectives(_createElementVNode("select", {
                                  "aria-label": "Espaço com limite compartilhado",
                                  "onUpdate:modelValue": $event => ((state.form.space_id) = $event)
                                }, [_createElementVNode("option", { value: null }, "Sem compartilhamento", 8, ["value"]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('spaces'), (r) => {
                                  return (_openBlock(), _createElementBlock("option", { value: r.id }, _toDisplayString(r.name), 9, ["value"]))
                                }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.space_id]])]), _createElementVNode("label", { class: "field wide" }, [_createTextVNode("Aviso para a turma"), _withDirectives(_createElementVNode("textarea", {
                                  "onUpdate:modelValue": $event => ((state.form.notice) = $event),
                                  maxlength: "1000"
                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.notice]])])], 64))
                              : _createCommentVNode("", true),
                            (state.kind==='offers')
                              ? (_openBlock(), _createElementBlock("label", {
                                  key: 7,
                                  class: "field wide"
                                }, [_createTextVNode("Condições e requisitos"), _withDirectives(_createElementVNode("textarea", {
                                  rows: "2",
                                  maxlength: "4000",
                                  "onUpdate:modelValue": $event => ((state.form.public_text) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.public_text]])]))
                              : _createCommentVNode("", true),
                            (state.kind==='campaigns')
                              ? (_openBlock(), _createElementBlock("label", {
                                  key: 8,
                                  class: "field wide"
                                }, [_createTextVNode("Descrição da campanha"), _withDirectives(_createElementVNode("textarea", {
                                  maxlength: "8000",
                                  "onUpdate:modelValue": $event => ((state.form.description) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.description]])]))
                              : _createCommentVNode("", true)
                          ], 512), [[_vShow, state.step===0]]),
                          (state.kind==='groups')
                            ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_withDirectives(_createElementVNode("section", {
                                class: "wide form-grid workshop-step",
                                "data-workshop-step": "1"
                              }, [
                                _createElementVNode("h3", { class: "wide" }, "Horários e dias"),
                                _createElementVNode("p", { class: "wide muted" }, "Selecione os dias da semana em que a turma se reúne. Para um encontro avulso, inclua a data em Exceções e vagas."),
                                _createElementVNode("label", { class: "field" }, [_createTextVNode("Das"), _withDirectives(_createElementVNode("input", {
                                  required: "",
                                  type: "time",
                                  "onUpdate:modelValue": $event => ((state.form.begin) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.begin]])]),
                                _createElementVNode("label", { class: "field" }, [_createTextVNode("Às"), _withDirectives(_createElementVNode("input", {
                                  required: "",
                                  type: "time",
                                  "onUpdate:modelValue": $event => ((state.form.finish) = $event)
                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.finish]])]),
                                _createElementVNode("fieldset", { class: "wide workshop-days" }, [_createElementVNode("legend", null, "Dias de aula"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'], (d, i) => {
                                  return (_openBlock(), _createElementBlock("label", null, [_withDirectives(_createElementVNode("input", {
                                    type: "checkbox",
                                    "onUpdate:modelValue": $event => ((state.form.weekdays) = $event),
                                    value: i
                                  }, null, 8, ["onUpdate:modelValue", "value"]), [[_vModelCheckbox, state.form.weekdays]]), _createTextVNode(_toDisplayString(d), 1)]))
                                }), 256))])
                              ], 512), [[_vShow, state.step===1]]), _withDirectives(_createElementVNode("section", {
                                class: "wide form-grid workshop-step",
                                "data-workshop-step": "2"
                              }, [
                                _createElementVNode("h3", { class: "wide" }, "Exceções e vagas"),
                                _createElementVNode("p", { class: "wide muted" }, "Use datas dentro da vigência da turma. Os limites por data substituem a capacidade geral somente naquele dia."),
                                _createElementVNode("div", { class: "workshop-dates" }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Data avulsa"), _withDirectives(_createElementVNode("input", {
                                  type: "date",
                                  min: state.form.starts,
                                  max: state.form.ends,
                                  "onUpdate:modelValue": $event => ((state.extraDate) = $event)
                                }, null, 8, ["min", "max", "onUpdate:modelValue"]), [[_vModelText, state.extraDate]])]), _createElementVNode("button", {
                                  type: "button",
                                  class: "btn btn-secondary",
                                  disabled: !dateAllowed(state.extraDate),
                                  onClick: $event => (dateAdd('extra'))
                                }, "Adicionar data", 8, ["disabled", "onClick"]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.form.extra, (d) => {
                                  return (_openBlock(), _createElementBlock("p", null, [_createTextVNode(_toDisplayString(dayLabel(d)) + " ", 1), _createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (state.form.extra=state.form.extra.filter(x=>x!==d))
                                  }, "Retirar", 8, ["onClick"])]))
                                }), 256))]),
                                _createElementVNode("div", { class: "workshop-dates" }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Exceção de calendário"), _withDirectives(_createElementVNode("input", {
                                  type: "date",
                                  min: state.form.starts,
                                  max: state.form.ends,
                                  "onUpdate:modelValue": $event => ((state.exceptDate) = $event)
                                }, null, 8, ["min", "max", "onUpdate:modelValue"]), [[_vModelText, state.exceptDate]])]), _createElementVNode("button", {
                                  type: "button",
                                  class: "btn btn-secondary",
                                  disabled: !dateAllowed(state.exceptDate),
                                  onClick: $event => (dateAdd('excluded'))
                                }, "Excluir dia da agenda", 8, ["disabled", "onClick"]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.form.excluded, (d) => {
                                  return (_openBlock(), _createElementBlock("p", null, [_createTextVNode(_toDisplayString(dayLabel(d)) + " ", 1), _createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (state.form.excluded=state.form.excluded.filter(x=>x!==d))
                                  }, "Retirar exceção", 8, ["onClick"])]))
                                }), 256))]),
                                _createElementVNode("div", { class: "wide workshop-dates" }, [
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Data com lotação específica"), _withDirectives(_createElementVNode("input", {
                                    type: "date",
                                    min: state.form.starts,
                                    max: state.form.ends,
                                    "onUpdate:modelValue": $event => ((state.limitDate) = $event)
                                  }, null, 8, ["min", "max", "onUpdate:modelValue"]), [[_vModelText, state.limitDate]])]),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Vagas nessa data"), _withDirectives(_createElementVNode("input", {
                                    type: "number",
                                    min: "0",
                                    max: "100000",
                                    "onUpdate:modelValue": $event => ((state.limit) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[
                                    _vModelText,
                                    state.limit,
                                    void 0,
                                    { number: true }
                                  ]])]),
                                  _createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    disabled: !dateAllowed(state.limitDate) || !Number.isInteger(state.limit) || state.limit<0 || state.limit>100000,
                                    onClick: $event => (state.form.capacities[state.limitDate]=state.limit)
                                  }, "Aplicar limite à data", 8, ["disabled", "onClick"]),
                                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.form.capacities, (n, d) => {
                                    return (_openBlock(), _createElementBlock("p", null, [_createTextVNode(_toDisplayString(dayLabel(d)) + " · " + _toDisplayString(n) + " vagas ", 1), _createElementVNode("button", {
                                      type: "button",
                                      class: "btn btn-secondary",
                                      onClick: $event => (delete state.form.capacities[d])
                                    }, "Retirar limite", 8, ["onClick"])]))
                                  }), 256))
                                ])
                              ], 512), [[_vShow, state.step===2]])], 64))
                            : _createCommentVNode("", true),
                          (state.kind==='offers')
                            ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
                                _withDirectives(_createElementVNode("section", {
                                  class: "wide form-grid workshop-step",
                                  "data-workshop-step": "1"
                                }, [
                                  _createElementVNode("h3", { class: "wide" }, "Turmas e escolhas"),
                                  _createElementVNode("p", { class: "wide muted" }, "Cada turma pode pertencer a um único grupo de escolha nesta oferta. Defina quantas opções o participante poderá selecionar."),
                                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.form.groups, (c, i) => {
                                    return (_openBlock(), _createElementBlock("fieldset", { class: "wide workshops-choice" }, [
                                      _createElementVNode("legend", null, "Grupo de escolha " + _toDisplayString(i+1), 1),
                                      _createElementVNode("div", { class: "workshops-choice-grid" }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Nome do grupo"), _withDirectives(_createElementVNode("input", {
                                        required: "",
                                        "onUpdate:modelValue": $event => ((c.name) = $event),
                                        placeholder: "Ex.: Escolha uma oficina"
                                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, c.name]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Mínimo de escolhas"), _withDirectives(_createElementVNode("input", {
                                        required: "",
                                        type: "number",
                                        min: "0",
                                        max: c.maximum,
                                        "onUpdate:modelValue": $event => ((c.minimum) = $event)
                                      }, null, 8, ["max", "onUpdate:modelValue"]), [[
                                        _vModelText,
                                        c.minimum,
                                        void 0,
                                        { number: true }
                                      ]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Máximo de escolhas"), _withDirectives(_createElementVNode("input", {
                                        required: "",
                                        type: "number",
                                        min: "1",
                                        max: c.groups.length || undefined,
                                        "onUpdate:modelValue": $event => ((c.maximum) = $event)
                                      }, null, 8, ["max", "onUpdate:modelValue"]), [[
                                        _vModelText,
                                        c.maximum,
                                        void 0,
                                        { number: true }
                                      ]])])]),
                                      _createElementVNode("p", { class: "field-label" }, "Turmas disponíveis neste grupo"),
                                      _createElementVNode("div", { class: "workshops-group-options" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('groups'), (r) => {
                                        return (_openBlock(), _createElementBlock("label", { key: r.id }, [_withDirectives(_createElementVNode("input", {
                                          type: "checkbox",
                                          "onUpdate:modelValue": $event => ((c.groups) = $event),
                                          value: r.id,
                                          disabled: choiceTaken(r.id,c)
                                        }, null, 8, ["onUpdate:modelValue", "value", "disabled"]), [[_vModelCheckbox, c.groups]]), _createTextVNode(_toDisplayString(r.name), 1)]))
                                      }), 128))]),
                                      _createElementVNode("label", { class: "workshops-inline-check" }, [_withDirectives(_createElementVNode("input", {
                                        type: "checkbox",
                                        "onUpdate:modelValue": $event => ((c.container) = $event)
                                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, c.container]]), _createTextVNode("Este grupo representa o período de permanência que inclui as oficinas.")]),
                                      (state.form.groups.length>1)
                                        ? (_openBlock(), _createElementBlock("button", {
                                            key: 0,
                                            type: "button",
                                            class: "link-button",
                                            onClick: $event => (state.form.groups.splice(i,1))
                                          }, "Remover grupo", 8, ["onClick"]))
                                        : _createCommentVNode("", true)
                                    ]))
                                  }), 256)),
                                  _createElementVNode("div", { class: "wide" }, [_createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (state.form.groups.push(choice()))
                                  }, "Adicionar grupo de escolha", 8, ["onClick"])])
                                ], 512), [[_vShow, state.step===1]]),
                                _withDirectives(_createElementVNode("section", {
                                  class: "wide form-grid workshop-step",
                                  "data-workshop-step": "2"
                                }, [
                                  _createElementVNode("h3", { class: "wide" }, "Quem pode participar"),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Público"), _withDirectives(_createElementVNode("select", {
                                    "aria-label": "Público",
                                    "onUpdate:modelValue": $event => ((state.form.audience) = $event)
                                  }, [_createElementVNode("option", { value: "escolar" }, "Alunos da escola"), _createElementVNode("option", { value: "aberto" }, "Também participantes externos")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.audience]])]),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Idade mínima"), _withDirectives(_createElementVNode("input", {
                                    type: "number",
                                    min: "0",
                                    max: "120",
                                    "onUpdate:modelValue": $event => ((state.form.age_min) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[
                                    _vModelText,
                                    state.form.age_min,
                                    void 0,
                                    { number: true }
                                  ]])]),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Idade máxima"), _withDirectives(_createElementVNode("input", {
                                    type: "number",
                                    min: state.form.age_min||0,
                                    max: "120",
                                    "onUpdate:modelValue": $event => ((state.form.age_max) = $event)
                                  }, null, 8, ["min", "onUpdate:modelValue"]), [[
                                    _vModelText,
                                    state.form.age_max,
                                    void 0,
                                    { number: true }
                                  ]])]),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Data de referência da idade"), _withDirectives(_createElementVNode("input", {
                                    type: "date",
                                    "onUpdate:modelValue": $event => ((state.form.age_date) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.age_date]])]),
                                  _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                    type: "checkbox",
                                    "onUpdate:modelValue": $event => ((state.form.combinable) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.form.combinable]]), _createTextVNode("Permitir combinação com outras ofertas")])
                                ], 512), [[_vShow, state.step===2]]),
                                _withDirectives(_createElementVNode("section", {
                                  class: "wide form-grid workshop-step",
                                  "data-workshop-step": "3"
                                }, [
                                  _createElementVNode("h3", { class: "wide" }, "Valores e cobrança"),
                                  _createElementVNode("p", { class: "wide muted" }, "Coletar dados não gera cobrança nem concede gratuidade."),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Política financeira"), _withDirectives(_createElementVNode("select", {
                                    "aria-label": "Política financeira",
                                    "onUpdate:modelValue": $event => ((state.form.billing) = $event)
                                  }, [_createElementVNode("option", { value: "coleta" }, "Somente coleta de dados"), _createElementVNode("option", { value: "externo" }, "Acerto separado pela entidade"), _createElementVNode("option", { value: "crm" }, "Emitir pelo CRM em ação financeira")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.billing]])]),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Valor em reais"), _withDirectives(_createElementVNode("input", {
                                    type: "number",
                                    required: state.form.billing==='crm',
                                    min: state.form.billing==='crm'?0.01:0,
                                    max: "99999999.99",
                                    step: ".01",
                                    "onUpdate:modelValue": $event => ((state.priceText) = $event),
                                    placeholder: "Sem valor informado"
                                  }, null, 8, ["required", "min", "onUpdate:modelValue"]), [[_vModelText, state.priceText]])]),
                                  (['oficina','adicional'].includes(state.form.kind))
                                    ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_withDirectives(_createElementVNode("input", {
                                        type: "checkbox",
                                        "onUpdate:modelValue": $event => ((state.form.per_activity) = $event)
                                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.form.per_activity]]), _createTextVNode("Preço por oficina selecionada")]))
                                    : _createCommentVNode("", true),
                                  _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                    type: "checkbox",
                                    "onUpdate:modelValue": $event => ((state.form.disclose) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.form.disclose]]), _createTextVNode("Divulgar o preço informado")]),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Periodicidade"), _createElementVNode("select", {
                                    "aria-label": "Periodicidade",
                                    value: state.form.kind==='diária'?'por data':state.form.frequency,
                                    onChange: $event => (state.form.frequency=$event.target.value),
                                    disabled: state.form.kind==='diária'
                                  }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['única','mensal','por data'], (v) => {
                                    return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                                  }), 256))], 40, ["value", "onChange", "disabled"])]),
                                  (state.form.billing==='crm')
                                    ? (_openBlock(), _createElementBlock("label", {
                                        key: 1,
                                        class: "field"
                                      }, [_createTextVNode("Permitir emissão a partir da etapa"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.form.issue_stage) = $event) }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['solicitada','reservada','confirmada'], (v) => {
                                        return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                                      }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.issue_stage]])]))
                                    : _createCommentVNode("", true),
                                  _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                    type: "checkbox",
                                    "onUpdate:modelValue": $event => ((state.form.require_paid) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.form.require_paid]]), _createTextVNode("Exigir recebimento confirmado para confirmar a vaga")]),
                                  (state.form.billing==='crm' && can('workshops.bill') && can('banking.write'))
                                    ? (_openBlock(), _createElementBlock("div", {
                                        key: 2,
                                        class: "wide"
                                      }, [(!state.form.benefit)
                                        ? (_openBlock(), _createElementBlock("button", {
                                            key: 0,
                                            type: "button",
                                            class: "btn btn-secondary",
                                            onClick: $event => (state.form.benefit={kind:'desconto',amount:0,starts:'',ends:null,reason:''})
                                          }, "Aprovar condição especial da oferta", 8, ["onClick"]))
                                        : (_openBlock(), _createElementBlock("fieldset", {
                                            key: 1,
                                            class: "form-grid"
                                          }, [
                                            _createElementVNode("legend", null, "Condição aprovada pela entidade"),
                                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Condição"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.form.benefit.kind) = $event) }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['gratuidade','desconto','isenção','bolsa'], (v) => {
                                              return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                                            }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.benefit.kind]])]),
                                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Valor final em reais"), _createElementVNode("input", {
                                              required: "",
                                              min: "0",
                                              type: "number",
                                              step: ".01",
                                              value: state.form.benefit.amount/100,
                                              onInput: $event => (state.form.benefit.amount=Math.round(Number($event.target.value)*100))
                                            }, null, 40, ["value", "onInput"])]),
                                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Vigente desde"), _withDirectives(_createElementVNode("input", {
                                              type: "date",
                                              required: "",
                                              "onUpdate:modelValue": $event => ((state.form.benefit.starts) = $event)
                                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.benefit.starts]])]),
                                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Vigente até"), _createElementVNode("input", {
                                              type: "date",
                                              value: state.form.benefit.ends,
                                              onInput: $event => (state.form.benefit.ends=$event.target.value||null)
                                            }, null, 40, ["value", "onInput"])]),
                                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Motivo da aprovação"), _withDirectives(_createElementVNode("input", {
                                              required: "",
                                              "onUpdate:modelValue": $event => ((state.form.benefit.reason) = $event)
                                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.benefit.reason]])]),
                                            _createElementVNode("button", {
                                              type: "button",
                                              class: "btn btn-secondary",
                                              onClick: $event => (state.form.benefit=null)
                                            }, "Retirar condição da oferta", 8, ["onClick"])
                                          ]))]))
                                    : _createCommentVNode("", true)
                                ], 512), [[_vShow, state.step===3]]),
                                _withDirectives(_createElementVNode("section", {
                                  class: "wide form-grid workshop-step",
                                  "data-workshop-step": "4"
                                }, [
                                  _createElementVNode("h3", { class: "wide" }, "Reserva, confirmação e termo de adesão"),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Ao receber o pedido"), _withDirectives(_createElementVNode("select", {
                                    "aria-label": "Ao receber o pedido",
                                    "onUpdate:modelValue": $event => ((state.form.on_submit) = $event)
                                  }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['solicitada','reservada','confirmada'], (v) => {
                                    return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                                  }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.on_submit]])]),
                                  (state.form.audience==='aberto')
                                    ? (_openBlock(), _createElementBlock("label", {
                                        key: 0,
                                        class: "field"
                                      }, [_createTextVNode("Ao receber a identificação externa"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.form.external_on_submit) = $event) }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['solicitada','reservada','confirmada'], (v) => {
                                        return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                                      }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.external_on_submit]])]))
                                    : _createCommentVNode("", true),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Validade da reserva em minutos"), _withDirectives(_createElementVNode("input", {
                                    type: "number",
                                    min: "1",
                                    max: "525600",
                                    "onUpdate:modelValue": $event => ((state.form.hold_minutes) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[
                                    _vModelText,
                                    state.form.hold_minutes,
                                    void 0,
                                    { number: true }
                                  ]])]),
                                  _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                    type: "checkbox",
                                    "onUpdate:modelValue": $event => ((state.form.waitlist) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.form.waitlist]]), _createTextVNode("Habilitar lista de espera")]),
                                  _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                    type: "checkbox",
                                    "onUpdate:modelValue": $event => ((state.form.changes) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.form.changes]]), _createTextVNode("Receber pedidos de troca e cancelamento")]),
                                  _createElementVNode("label", { class: "field" }, [_createTextVNode("Tratamento de títulos já emitidos em troca ou cancelamento"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.form.settlement) = $event) }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['análise','encerramento','proporcionalidade','devolução'], (v) => {
                                    return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                                  }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.form.settlement]])]),
                                  _createElementVNode("label", { class: "field wide" }, [_createTextVNode("Política de troca, cancelamento e acerto financeiro"), _withDirectives(_createElementVNode("textarea", {
                                    maxlength: "2000",
                                    "onUpdate:modelValue": $event => ((state.form.cancellation_policy) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.cancellation_policy]])]),
                                  _createElementVNode("label", { class: "field wide" }, [_createTextVNode("Termo de adesão"), _withDirectives(_createElementVNode("textarea", {
                                    maxlength: "12000",
                                    "onUpdate:modelValue": $event => ((state.form.term) = $event)
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.term]])])
                                ], 512), [[_vShow, state.step===4]])
                              ], 64))
                            : _createCommentVNode("", true),
                          (state.kind==='campaigns')
                            ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [_withDirectives(_createElementVNode("section", {
                                class: "wide form-grid workshop-step",
                                "data-workshop-step": "1"
                              }, [_createElementVNode("h3", { class: "wide" }, "Ofertas"), _createElementVNode("fieldset", { class: "wide workshops-choice" }, [_createElementVNode("legend", null, "Ofertas da campanha"), (!list('offers').length)
                                ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Cadastre uma oferta para incluí-la na campanha."))
                                : _createCommentVNode("", true), _createElementVNode("div", { class: "workshops-group-options" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(list('offers'), (r) => {
                                return (_openBlock(), _createElementBlock("div", null, [_createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                  type: "checkbox",
                                  "onUpdate:modelValue": $event => ((state.form.offers) = $event),
                                  value: r.id
                                }, null, 8, ["onUpdate:modelValue", "value"]), [[_vModelCheckbox, state.form.offers]]), _createTextVNode(_toDisplayString(r.name), 1)])]))
                              }), 256))])])], 512), [[_vShow, state.step===1]]), _withDirectives(_createElementVNode("section", {
                                class: "wide form-grid workshop-step",
                                "data-workshop-step": "2"
                              }, [_createElementVNode("h3", { class: "wide" }, "Divulgação"), _createElementVNode("div", { class: "wide workshop-lookup" }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Anexar cartaz PNG ou JPEG"), _createElementVNode("input", {
                                type: "file",
                                accept: "image/jpeg,image/png",
                                onChange: uploadPoster
                              }, null, 40, ["onChange"])]), (state.form.poster_file)
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 0,
                                    class: "btn btn-secondary",
                                    type: "button",
                                    onClick: $event => (state.form.poster_file=null)
                                  }, "Retirar cartaz", 8, ["onClick"]))
                                : _createCommentVNode("", true)]), _createElementVNode("label", { class: "field wide" }, [_createTextVNode("Link externo opcional do cartaz"), _withDirectives(_createElementVNode("input", {
                                type: "url",
                                "onUpdate:modelValue": $event => ((state.form.poster) = $event)
                              }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.form.poster]])])], 512), [[_vShow, state.step===2]])], 64))
                            : _createCommentVNode("", true)
                        ], 64))
                      : (state.instructorGroup)
                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 4 }, [
                            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.instructors.filter(i=>i.group_id===state.instructorGroup), (i) => {
                              return (_openBlock(), _createElementBlock("p", { class: "wide" }, _toDisplayString(i.name) + " · " + _toDisplayString(i.role) + " · " + _toDisplayString(dayLabel(i.starts)) + " — " + _toDisplayString(dayLabel(i.ends)||'em aberto') + " · " + _toDisplayString(i.reason), 1))
                            }), 256)),
                            _createElementVNode("div", { class: "wide workshop-lookup" }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Buscar pessoa no Cadastro Único"), _withDirectives(_createElementVNode("input", {
                              type: "search",
                              "onUpdate:modelValue": $event => ((state.personSearch) = $event),
                              onKeydown: _withKeys(_withModifiers(findPeople, ["prevent"]), ["enter"])
                            }, null, 40, ["onUpdate:modelValue", "onKeydown"]), [[_vModelText, state.personSearch]])]), _createElementVNode("button", {
                              type: "button",
                              class: "btn btn-secondary",
                              onClick: findPeople
                            }, "Buscar pessoa", 8, ["onClick"])]),
                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Profissional"), _withDirectives(_createElementVNode("select", {
                              "aria-label": "Profissional",
                              required: "",
                              "onUpdate:modelValue": $event => ((state.assignment.person_id) = $event)
                            }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.people, (p) => {
                              return (_openBlock(), _createElementBlock("option", { value: p.id }, _toDisplayString(p.name), 9, ["value"]))
                            }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assignment.person_id]])]),
                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Função"), _withDirectives(_createElementVNode("select", {
                              "aria-label": "Função",
                              "onUpdate:modelValue": $event => ((state.assignment.role) = $event)
                            }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['titular','auxiliar','substituto'], (v) => {
                              return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                            }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assignment.role]])]),
                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Encerrar vínculo anterior na troca"), _withDirectives(_createElementVNode("select", {
                              "aria-label": "Encerrar vínculo anterior na troca",
                              "onUpdate:modelValue": $event => ((state.assignment.replace_id) = $event)
                            }, [_createElementVNode("option", { value: null }, "Apenas adicionar vínculo", 8, ["value"]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.instructors.filter(i=>i.group_id===state.instructorGroup && i.role===state.assignment.role), (i) => {
                              return (_openBlock(), _createElementBlock("option", { value: i.id }, _toDisplayString(i.name) + " · " + _toDisplayString(dayLabel(i.starts)), 9, ["value"]))
                            }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assignment.replace_id]])]),
                            _createElementVNode("label", { class: "field" }, [_createTextVNode("A partir de"), _withDirectives(_createElementVNode("input", {
                              type: "date",
                              required: "",
                              "onUpdate:modelValue": $event => ((state.assignment.starts) = $event)
                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assignment.starts]])]),
                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Até"), _withDirectives(_createElementVNode("input", {
                              type: "date",
                              "onUpdate:modelValue": $event => ((state.assignment.ends) = $event)
                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assignment.ends]])]),
                            _createElementVNode("label", { class: "field" }, [_createTextVNode("Motivo"), _withDirectives(_createElementVNode("input", {
                              required: "",
                              "onUpdate:modelValue": $event => ((state.assignment.reason) = $event)
                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assignment.reason]])])
                          ], 64))
                        : (state.action==='detail')
                          ? (_openBlock(), _createElementBlock(_Fragment, { key: 5 }, [_createElementVNode("div", { class: "wide" }, [
                              _createElementVNode("p", { class: "eyebrow" }, _toDisplayString(state.reg.protocol) + " · " + _toDisplayString(state.reg.status), 1),
                              _createElementVNode("h3", null, _toDisplayString(state.reg.student), 1),
                              _createElementVNode("p", null, _toDisplayString(state.reg.name) + " · " + _toDisplayString(state.reg.selected.join(', ')), 1),
                              (state.reg.expires)
                                ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Reserva até " + _toDisplayString(new Date(state.reg.expires).toLocaleString('pt-BR')), 1))
                                : _createCommentVNode("", true),
                              _createElementVNode("details", null, [
                                _createElementVNode("summary", null, "Comprovante da adesão"),
                                _createElementVNode("p", null, _toDisplayString(dayLabel(state.reg.created_at)) + " · " + _toDisplayString(state.reg.source), 1),
                                (state.reg.term)
                                  ? (_openBlock(), _createElementBlock("p", { key: 0 }, _toDisplayString(state.reg.term) + " · " + _toDisplayString(state.reg.accepted?'Aceito':'Aguardando aceite'), 1))
                                  : _createCommentVNode("", true),
                                (state.reg.price!=null)
                                  ? (_openBlock(), _createElementBlock("p", { key: 1 }, _toDisplayString(money(state.reg.price)) + " · " + _toDisplayString(state.reg.frequency), 1))
                                  : _createCommentVNode("", true),
                                (state.reg.financial_review)
                                  ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Acerto financeiro · " + _toDisplayString(state.reg.financial_review.policy) + " · " + _toDisplayString(state.reg.financial_review.status), 1))
                                  : _createCommentVNode("", true),
                                (state.reg.approved_billing!=null)
                                  ? (_openBlock(), _createElementBlock("p", { key: 3 }, "Cobrança autorizada posteriormente · " + _toDisplayString(money(state.reg.approved_billing)), 1))
                                  : _createCommentVNode("", true),
                                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.reg.bills, (b) => {
                                  return (_openBlock(), _createElementBlock("p", null, _toDisplayString(b.period) + " · " + _toDisplayString(money(Number(b.amount)*100)) + " · " + _toDisplayString(dayLabel(b.due)) + " · " + _toDisplayString(b.status), 1))
                                }), 256)),
                                (state.reg.condition)
                                  ? (_openBlock(), _createElementBlock("p", { key: 4 }, "Condição aprovada · " + _toDisplayString(state.reg.condition.kind) + " · " + _toDisplayString(dayLabel(state.reg.condition.starts)), 1))
                                  : _createCommentVNode("", true)
                              ])
                            ]), _createElementVNode("section", { class: "wide" }, [_createElementVNode("h3", null, "Solicitações da família"), (!state.reg.requests.length)
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 0,
                                  class: "muted"
                                }, "Nenhuma solicitação registrada."))
                              : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.reg.requests, (e) => {
                              return (_openBlock(), _createElementBlock("article", {
                                key: e.id,
                                class: "list-row"
                              }, [_createElementVNode("div", null, [_createElementVNode("strong", null, "Pedido de " + _toDisplayString(e.action), 1), _createElementVNode("p", null, _toDisplayString(dayLabel(e.at)) + " · " + _toDisplayString(e.reason), 1), _createElementVNode("small", null, _toDisplayString(e.status), 1)]), (e.status==='pendente' && can('workshops.enroll'))
                                ? (_openBlock(), _createElementBlock("div", {
                                    key: 0,
                                    class: "actions compact"
                                  }, [(state.reg.status!=='cancelada' && (e.action==='cancelamento'||['confirmada','reservada'].includes(state.reg.status)))
                                    ? (_openBlock(), _createElementBlock("button", {
                                        key: 0,
                                        type: "button",
                                        class: "link-button",
                                        onClick: $event => (action(state.reg,e.action==='troca'?'transfer':'decision',e))
                                      }, "Atender pedido", 8, ["onClick"]))
                                    : _createCommentVNode("", true), _createElementVNode("button", {
                                    type: "button",
                                    class: "link-button",
                                    onClick: $event => (action(state.reg,'decline',e))
                                  }, "Indeferir", 8, ["onClick"])]))
                                : _createCommentVNode("", true)]))
                            }), 128))]), _createElementVNode("section", { class: "wide" }, [_createElementVNode("h3", null, "Ações da inscrição"), _createElementVNode("div", { class: "actions" }, [
                              (can('workshops.enroll'))
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 0,
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (receipt(state.reg))
                                  }, "Baixar comprovante", 8, ["onClick"]))
                                : _createCommentVNode("", true),
                              (admin&&can('workshops.enroll'))
                                ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [_createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (action(state.reg,'decision'))
                                  }, "Analisar", 8, ["onClick"]), _createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (action(state.reg,'transfer'))
                                  }, "Trocar turma", 8, ["onClick"]), _createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (action(state.reg,'history'))
                                  }, "Histórico", 8, ["onClick"])], 64))
                                : _createCommentVNode("", true),
                              (admin && can('workshops.bill') && can('banking.write') && state.reg.billing!=='crm')
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 2,
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (action(state.reg,'approve-billing'))
                                  }, "Autorizar cobrança posterior", 8, ["onClick"]))
                                : _createCommentVNode("", true),
                              (admin && can('workshops.bill') && can('banking.write') && state.reg.billing==='crm')
                                ? (_openBlock(), _createElementBlock(_Fragment, { key: 3 }, [_createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (action(state.reg,'invoice'))
                                  }, "Faturar pelo CRM", 8, ["onClick"]), _createElementVNode("button", {
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (action(state.reg,'condition'))
                                  }, "Condição especial", 8, ["onClick"])], 64))
                                : _createCommentVNode("", true),
                              (admin && can('workshops.bill') && can('banking.write') && state.reg.financial_review?.status==='pendente')
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 4,
                                    type: "button",
                                    class: "btn btn-secondary",
                                    onClick: $event => (action(state.reg,'settlement'))
                                  }, "Registrar acerto financeiro", 8, ["onClick"]))
                                : _createCommentVNode("", true)
                            ])])], 64))
                          : (state.action==='history')
                            ? (_openBlock(true), _createElementBlock(_Fragment, { key: 6 }, _renderList(state.history, (e) => {
                                return (_openBlock(), _createElementBlock("p", null, _toDisplayString(dayLabel(e.at)) + " · " + _toDisplayString(e.actor) + " · " + _toDisplayString(e.details.status||e.details.action||e.action) + " " + _toDisplayString(e.details.reason), 1))
                              }), 256))
                            : (_openBlock(), _createElementBlock(_Fragment, { key: 7 }, [
                                _createElementVNode("p", { class: "wide" }, _toDisplayString(state.reg.protocol) + " · " + _toDisplayString(state.reg.name), 1),
                                (state.request)
                                  ? (_openBlock(), _createElementBlock("p", {
                                      key: 0,
                                      class: "wide"
                                    }, [_createElementVNode("strong", null, "Pedido de " + _toDisplayString(state.request.action), 1), _createTextVNode(" · " + _toDisplayString(state.request.reason), 1)]))
                                  : _createCommentVNode("", true),
                                (state.action==='decision')
                                  ? (_openBlock(), _createElementBlock("label", {
                                      key: 1,
                                      class: "field"
                                    }, [_createTextVNode("Decisão"), _withDirectives(_createElementVNode("select", {
                                      "onUpdate:modelValue": $event => ((state.decision) = $event),
                                      disabled: !!state.request
                                    }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['reservada','confirmada','espera','cancelada'], (v) => {
                                      return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                                    }), 256))], 8, ["onUpdate:modelValue", "disabled"]), [[_vModelSelect, state.decision]])]))
                                  : _createCommentVNode("", true),
                                (state.action==='transfer')
                                  ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(selectedOffer()?.groups, (c) => {
                                      return (_openBlock(), _createElementBlock("fieldset", null, [_createElementVNode("legend", null, _toDisplayString(c.name), 1), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(c.options, (o) => {
                                        return (_openBlock(), _createElementBlock("label", null, [_withDirectives(_createElementVNode("input", {
                                          type: "checkbox",
                                          value: o.id,
                                          "onUpdate:modelValue": $event => ((state.selected) = $event)
                                        }, null, 8, ["value", "onUpdate:modelValue"]), [[_vModelCheckbox, state.selected]]), _createTextVNode(_toDisplayString(o.name), 1)]))
                                      }), 256))]))
                                    }), 256)), (selectedOffer()?.kind==='diária')
                                      ? (_openBlock(), _createElementBlock("label", {
                                          key: 0,
                                          class: "field"
                                        }, [_createTextVNode("Nova data"), _withDirectives(_createElementVNode("input", {
                                          required: "",
                                          type: "date",
                                          "onUpdate:modelValue": $event => ((state.day) = $event)
                                        }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.day]])]))
                                      : _createCommentVNode("", true)], 64))
                                  : _createCommentVNode("", true),
                                (state.action==='settlement')
                                  ? (_openBlock(), _createElementBlock(_Fragment, { key: 3 }, [_createElementVNode("p", null, _toDisplayString(state.reg.financial_review.policy) + " · " + _toDisplayString(state.reg.financial_review.action), 1), _createElementVNode("label", { class: "field" }, [_createTextVNode("Valor do acerto realizado (R$)"), _withDirectives(_createElementVNode("input", {
                                      type: "number",
                                      min: "0",
                                      step: ".01",
                                      required: "",
                                      "onUpdate:modelValue": $event => ((state.conditionAmount) = $event)
                                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.conditionAmount]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Referência da decisão ou comprovante no CRM"), _withDirectives(_createElementVNode("input", {
                                      required: "",
                                      "onUpdate:modelValue": $event => ((state.settlementRef) = $event)
                                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.settlementRef]])])], 64))
                                  : _createCommentVNode("", true),
                                (state.action==='invoice')
                                  ? (_openBlock(), _createElementBlock(_Fragment, { key: 4 }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Cliente vinculado no CRM (ID)"), _withDirectives(_createElementVNode("input", {
                                      type: "number",
                                      required: "",
                                      min: "1",
                                      "onUpdate:modelValue": $event => ((state.clientId) = $event)
                                    }, null, 8, ["onUpdate:modelValue"]), [[
                                      _vModelText,
                                      state.clientId,
                                      void 0,
                                      { number: true }
                                    ]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Vencimento"), _withDirectives(_createElementVNode("input", {
                                      type: "date",
                                      required: "",
                                      "onUpdate:modelValue": $event => ((state.due) = $event)
                                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.due]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Conexão financeira da escola"), _withDirectives(_createElementVNode("input", {
                                      required: "",
                                      "onUpdate:modelValue": $event => ((state.crm) = $event),
                                      placeholder: "Identificador da conexão no CRM"
                                    }, null, 8, ["onUpdate:modelValue"]), [[
                                      _vModelText,
                                      state.crm,
                                      void 0,
                                      { trim: true }
                                    ]])])], 64))
                                  : _createCommentVNode("", true),
                                (state.action==='approve-billing')
                                  ? (_openBlock(), _createElementBlock("label", {
                                      key: 5,
                                      class: "field"
                                    }, [_createTextVNode("Valor autorizado para emissão posterior (R$)"), _withDirectives(_createElementVNode("input", {
                                      type: "number",
                                      min: ".01",
                                      step: ".01",
                                      required: "",
                                      "onUpdate:modelValue": $event => ((state.conditionAmount) = $event)
                                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.conditionAmount]])]))
                                  : _createCommentVNode("", true),
                                (state.action==='condition')
                                  ? (_openBlock(), _createElementBlock(_Fragment, { key: 6 }, [
                                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Condição"), _withDirectives(_createElementVNode("select", {
                                        "aria-label": "Condição",
                                        "onUpdate:modelValue": $event => ((state.condition) = $event)
                                      }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['desconto','gratuidade','bolsa','isenção'], (v) => {
                                        return (_openBlock(), _createElementBlock("option", null, _toDisplayString(v), 1))
                                      }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.condition]])]),
                                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Valor final aprovado (R$)"), _withDirectives(_createElementVNode("input", {
                                        type: "number",
                                        min: "0",
                                        step: ".01",
                                        required: "",
                                        "onUpdate:modelValue": $event => ((state.conditionAmount) = $event)
                                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.conditionAmount]])]),
                                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Início"), _withDirectives(_createElementVNode("input", {
                                        required: "",
                                        type: "date",
                                        "onUpdate:modelValue": $event => ((state.conditionFrom) = $event)
                                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.conditionFrom]])]),
                                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Fim"), _withDirectives(_createElementVNode("input", {
                                        type: "date",
                                        "onUpdate:modelValue": $event => ((state.conditionUntil) = $event)
                                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.conditionUntil]])])
                                    ], 64))
                                  : _createCommentVNode("", true),
                                (state.action!=='invoice')
                                  ? (_openBlock(), _createElementBlock("label", {
                                      key: 7,
                                      class: "field"
                                    }, [_createTextVNode("Motivo "), (state.request)
                                      ? (_openBlock(), _createElementBlock("small", { key: 0 }, "(uso interno)"))
                                      : _createCommentVNode("", true), _withDirectives(_createElementVNode("input", {
                                      required: "",
                                      maxlength: "500",
                                      "onUpdate:modelValue": $event => ((state.reason) = $event)
                                    }, null, 8, ["onUpdate:modelValue"]), [[
                                      _vModelText,
                                      state.reason,
                                      void 0,
                                      { trim: true }
                                    ]])]))
                                  : _createCommentVNode("", true)
                              ], 64))], 8, ["disabled"])])], 2), _createElementVNode("footer", { class: "modal-footer" }, [_createElementVNode("button", {
                type: "button",
                class: "btn btn-secondary",
                disabled: state.busy,
                onClick: closeDialog
              }, _toDisplayString(closeOnlyFooter?'Fechar':'Cancelar'), 9, ["disabled", "onClick"]), (state.preview && previewRow && can('workshops.publish') && previewRow.state!=='published')
                ? (_openBlock(), _createElementBlock("button", {
                    key: 0,
                    type: "button",
                    class: "btn btn-primary",
                    disabled: state.busy,
                    onClick: $event => (publication(previewRow,'publish'))
                  }, "Publicar para inscrição online", 8, ["disabled", "onClick"]))
                : _createCommentVNode("", true), (!closeOnlyFooter)
                ? (_openBlock(), _createElementBlock("button", {
                    key: 1,
                    class: "btn btn-primary",
                    type: "submit",
                    disabled: state.busy || (state.orderOpen && !selectedOffer()) || (state.action==='invoice' && !state.crm)
                  }, _toDisplayString(state.orderOpen?(state.confirmReview?'Enviar inscrição':'Revisar inscrição'):state.form?'Salvar cadastro':state.instructorGroup?'Salvar vínculo':'Registrar'), 9, ["disabled"]))
                : _createCommentVNode("", true)])], 40, ["onInvalidCapture", "onSubmit"])], 10, ["aria-label", "aria-busy"])]))
            : _createCommentVNode("", true)], 8, ["to"]))
        : _createCommentVNode("", true)
    ], 10, ["aria-busy", "data-workspace-dirty"]))
  }
},operationPortal:function render(_ctx, _cache) {
  with (_ctx) {
    const { toDisplayString: _toDisplayString, createElementVNode: _createElementVNode, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, renderList: _renderList, Fragment: _Fragment, createTextVNode: _createTextVNode, normalizeClass: _normalizeClass } = _Vue

    return (_openBlock(), _createElementBlock("section", { class: "panel family-detail-panel" }, [_createElementVNode("div", { class: "panel-header" }, [_createElementVNode("h3", null, _toDisplayString(mode==='supplies'?'Lista e entrega de material':'Faturas e recebimentos'), 1), (mode!=='supplies')
      ? (_openBlock(), _createElementBlock("button", {
          key: 0,
          type: "button",
          class: "link-button",
          onClick: loadOperations
        }, "Atualizar", 8, ["onClick"]))
      : _createCommentVNode("", true)]), (data.error)
      ? (_openBlock(), _createElementBlock("p", {
          key: 0,
          class: "alert error",
          role: "alert"
        }, _toDisplayString(data.error), 1))
      : (data.busy)
        ? (_openBlock(), _createElementBlock("p", {
            key: 1,
            role: "status"
          }, "Carregando…"))
        : (!data.rows.length)
          ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Nenhum registro disponível para este aluno."))
          : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(data.rows, (r) => {
      return (_openBlock(), _createElementBlock("article", {
        class: _normalizeClass(["panel", {'family-supply':mode==='supplies'}]),
        key: r.id
      }, [(mode==='supplies')
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
            _createElementVNode("h4", null, _toDisplayString(r.name) + " · " + _toDisplayString(r.period), 1),
            _createElementVNode("p", null, _toDisplayString(r.audience.kind) + " · " + _toDisplayString(r.audience.name) + " · " + _toDisplayString(r.audience.year), 1),
            _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", {
              type: "button",
              class: "btn btn-primary",
              disabled: data.busy||downloading,
              onClick: $event => (supplyPdf(r))
            }, "Baixar lista em PDF", 8, ["disabled", "onClick"]), _createElementVNode("button", {
              type: "button",
              class: "btn btn-secondary",
              disabled: data.busy||downloading,
              onClick: $event => (supplyPdf(r,true))
            }, _toDisplayString(r.items.some(i=>i.pending && !i.optional)?'Baixar pendências':'Baixar comprovante'), 9, ["disabled", "onClick"])]),
            _createElementVNode("p", { class: "small muted" }, "Apresente o QR Code ou o código de barras desta lista na secretaria ao entregar os materiais."),
            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(r.items, (i) => {
              return (_openBlock(), _createElementBlock("div", {
                class: "family-supply-item",
                key: i.product_id
              }, [
                _createElementVNode("strong", null, _toDisplayString(i.description), 1),
                _createTextVNode(" · " + _toDisplayString(i.optional?'Opcional':'Previsto') + " " + _toDisplayString(i.expected/1000) + " " + _toDisplayString(i.unit) + " ", 1),
                _createElementVNode("p", null, "Recebido " + _toDisplayString(i.received/1000) + " · Dispensado " + _toDisplayString(i.waived/1000) + " · Pendente " + _toDisplayString(i.pending/1000), 1),
                _createElementVNode("p", { class: "muted small" }, "Em custódia " + _toDisplayString(i.custody/1000) + " · Utilizado " + _toDisplayString(i.consumed/1000), 1),
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(i.history, (h) => {
                  return (_openBlock(), _createElementBlock("p", { key: h.id }, [_createTextVNode(_toDisplayString(receiptDate(h.day)) + " · " + _toDisplayString(h.kind) + " · " + _toDisplayString(h.quantity) + " ", 1), _createElementVNode("button", {
                    type: "button",
                    class: "link-button",
                    onClick: $event => (receipt('delivery',h.id))
                  }, "Comprovante", 8, ["onClick"])]))
                }), 128))
              ]))
            }), 128))
          ], 64))
        : (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
            _createElementVNode("h4", null, _toDisplayString(r.invoice||r.label), 1),
            _createElementVNode("p", null, "Vencimento " + _toDisplayString(r.due) + " · Valor " + _toDisplayString(money(r.amount)) + " · Recebido " + _toDisplayString(money(r.paid)) + " · Saldo " + _toDisplayString(money(r.balance)), 1),
            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(r.items, (i) => {
              return (_openBlock(), _createElementBlock("div", null, _toDisplayString(i.label) + " · " + _toDisplayString(i.quantity) + " × " + _toDisplayString(money(i.price)), 1))
            }), 256)),
            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(r.receipts, (e) => {
              return (_openBlock(), _createElementBlock("div", null, [_createTextVNode(_toDisplayString(e.day) + " · " + _toDisplayString(e.kind) + " · " + _toDisplayString(money(e.amount)) + " ", 1), _createElementVNode("button", {
                class: "link-button",
                onClick: $event => (receipt('cash',e.id))
              }, "Comprovante", 8, ["onClick"])]))
            }), 256))
          ], 64))], 2))
    }), 128))]))
  }
},familyPortal:function render(_ctx, _cache) {
  with (_ctx) {
    const { createElementVNode: _createElementVNode, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, toDisplayString: _toDisplayString, createTextVNode: _createTextVNode, resolveComponent: _resolveComponent, createBlock: _createBlock, renderList: _renderList, Fragment: _Fragment, vModelText: _vModelText, withModifiers: _withModifiers, withKeys: _withKeys, withDirectives: _withDirectives, vModelDynamic: _vModelDynamic, normalizeClass: _normalizeClass, vShow: _vShow, toHandlers: _toHandlers, mergeProps: _mergeProps, vModelSelect: _vModelSelect, vModelCheckbox: _vModelCheckbox } = _Vue

    const _component_workshop_panel = _resolveComponent("workshop-panel")
    const _component_assistant_operator = _resolveComponent("assistant-operator")
    const _component_portal_mail = _resolveComponent("portal-mail")
    const _component_operation_portal = _resolveComponent("operation-portal")
    const _component_learning_portal = _resolveComponent("learning-portal")
    const _component_portal_protocols = _resolveComponent("portal-protocols")

    return (_openBlock(), _createElementBlock("div", {
      class: "family-root",
      "aria-busy": s.busy,
      onKeydown: _withKeys($event => (operator.open=false), ["esc"])
    }, [_createElementVNode("a", {
      class: "skip",
      href: "#family-content"
    }, "Ir para conteúdo"), (!s.ready)
      ? (_openBlock(), _createElementBlock("main", {
          key: 0,
          id: "family-content",
          class: "loading-screen",
          role: "status"
        }, "Carregando seu espaço…"))
      : (!s.account)
        ? (_openBlock(), _createElementBlock("main", {
            key: 1,
            id: "family-content",
            class: "auth-layout family-auth"
          }, [_createElementVNode("section", { class: "auth-intro" }, [_createElementVNode("div", { class: "official-brand" }, [(identity.logo_url)
            ? (_openBlock(), _createElementBlock("img", {
                key: 0,
                src: identity.logo_url,
                alt: identity.display_name
              }, null, 8, ["src", "alt"]))
            : (_openBlock(), _createElementBlock("strong", {
                key: 1,
                class: "institution-name"
              }, _toDisplayString(identity.display_name), 1))]), _createElementVNode("div", { class: "auth-copy" }, [_createElementVNode("p", { class: "eyebrow" }, "PORTAL DO ALUNO E RESPONSÁVEL"), _createElementVNode("h1", null, [
            _createTextVNode("A vida escolar."),
            _createElementVNode("br"),
            _createTextVNode("Mais perto"),
            _createElementVNode("br"),
            _createTextVNode("da sua família.")
          ])])]), _createElementVNode("section", { class: "auth-panel" }, [workshopCampaign
            ? (_openBlock(), _createBlock(_component_workshop_panel, {
                key: 0,
                area: "public",
                campaign: workshopCampaign,
                request: mail.request
              }, null, 8, ["campaign", "request"]))
            : _createCommentVNode("", true), (mfa.state.challenge)
            ? (_openBlock(), _createElementBlock("section", {
                key: 1,
                class: "auth-form"
              }, [_createElementVNode("div", {
                class: "mfa-box",
                "aria-live": "polite"
              }, [(mfa.state.error)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 0,
                    role: "alert",
                    class: "alert error"
                  }, _toDisplayString(mfa.state.error), 1))
                : _createCommentVNode("", true), (mfa.state.codes.length)
                ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
                    _createElementVNode("h2", null, "Guarde seus códigos de recuperação"),
                    _createElementVNode("p", null, "Use um código se perder o autenticador. Cada código funciona uma única vez; eles não serão exibidos novamente."),
                    _createElementVNode("div", { class: "mfa-codes" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(mfa.state.codes, (code) => {
                      return (_openBlock(), _createElementBlock("code", { key: code }, _toDisplayString(code), 1))
                    }), 128))]),
                    _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", {
                      class: "btn btn-secondary",
                      type: "button",
                      onClick: mfa.downloadCodes
                    }, "Salvar códigos", 8, ["onClick"]), _createElementVNode("button", {
                      class: "btn btn-primary",
                      type: "button",
                      disabled: mfa.state.busy,
                      onClick: mfa.acknowledge
                    }, "Guardei os códigos · Continuar", 8, ["disabled", "onClick"])])
                  ], 64))
                : (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [
                    _createElementVNode("h2", null, _toDisplayString(mfa.state.enrolling?'Ative a autenticação em duas etapas':'Confirme seu acesso'), 1),
                    (mfa.state.enrolling)
                      ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("p", null, "Adicione esta conta ao seu aplicativo autenticador e informe o código gerado."), (mfa.state.qr)
                          ? (_openBlock(), _createElementBlock("img", {
                              key: 0,
                              src: mfa.state.qr,
                              class: "mfa-qr",
                              alt: "QR Code para configurar seu autenticador"
                            }, null, 8, ["src"]))
                          : _createCommentVNode("", true), _createElementVNode("details", null, [_createElementVNode("summary", null, "Digitar chave manualmente"), _createElementVNode("code", { class: "mfa-secret" }, _toDisplayString(mfa.state.secret), 1)])], 64))
                      : (_openBlock(), _createElementBlock("p", { key: 1 }, "Informe o código do autenticador ou um código de recuperação.")),
                    _createElementVNode("label", { class: "field" }, [_createTextVNode(_toDisplayString(mfa.state.enrolling?'Código de 6 dígitos':'Código do autenticador ou de recuperação'), 1), _withDirectives(_createElementVNode("input", {
                      "onUpdate:modelValue": $event => ((mfa.state.code) = $event),
                      autocomplete: "one-time-code",
                      inputmode: mfa.state.enrolling?'numeric':'text',
                      maxlength: "30",
                      disabled: mfa.state.busy,
                      onKeydown: _withKeys(_withModifiers(mfa.finish, ["prevent"]), ["enter"])
                    }, null, 40, ["onUpdate:modelValue", "inputmode", "disabled", "onKeydown"]), [[_vModelText, mfa.state.code]])]),
                    _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", {
                      type: "button",
                      class: "btn btn-secondary",
                      disabled: mfa.state.busy,
                      onClick: mfa.cancel
                    }, "Voltar", 8, ["disabled", "onClick"]), _createElementVNode("button", {
                      type: "button",
                      class: "btn btn-primary",
                      disabled: mfa.state.busy || !mfa.state.code,
                      onClick: mfa.finish
                    }, _toDisplayString(mfa.state.busy?'Validando…':'Confirmar'), 9, ["disabled", "onClick"])])
                  ], 64))])]))
            : (_openBlock(), _createElementBlock("form", {
                key: 2,
                class: "auth-form",
                onSubmit: _withModifiers(login, ["prevent"])
              }, [
                _createElementVNode("header", { class: "auth-heading" }, [_createElementVNode("p", { class: "eyebrow" }, _toDisplayString(identity.display_name), 1), _createElementVNode("h2", null, "Acesse seu portal"), _createElementVNode("p", { class: "muted" }, "Informe suas credenciais para continuar.")]),
                (s.error)
                  ? (_openBlock(), _createElementBlock("p", {
                      key: 0,
                      class: "alert error",
                      role: "alert"
                    }, _toDisplayString(s.error), 1))
                  : _createCommentVNode("", true),
                _createElementVNode("label", { class: "field" }, [_createTextVNode("E-mail"), _withDirectives(_createElementVNode("input", {
                  type: "email",
                  "onUpdate:modelValue": $event => ((s.email) = $event),
                  inputmode: "email",
                  autocapitalize: "none",
                  spellcheck: false,
                  enterkeyhint: "next",
                  required: "",
                  autocomplete: "username",
                  placeholder: "seu.email@exemplo.com",
                  disabled: s.busy
                }, null, 8, ["onUpdate:modelValue", "spellcheck", "disabled"]), [[_vModelText, s.email]])]),
                _createElementVNode("div", { class: "field" }, [_createElementVNode("label", { for: "family-password" }, "Senha"), _createElementVNode("div", { class: "password-control" }, [_withDirectives(_createElementVNode("input", {
                  id: "family-password",
                  "onUpdate:modelValue": $event => ((s.password) = $event),
                  type: s.passwordVisible?'text':'password',
                  required: "",
                  maxlength: "128",
                  autocomplete: "current-password",
                  enterkeyhint: "go",
                  placeholder: "Sua senha de acesso",
                  disabled: s.busy
                }, null, 8, ["onUpdate:modelValue", "type", "disabled"]), [[_vModelDynamic, s.password]]), _createElementVNode("button", {
                  class: "password-toggle",
                  type: "button",
                  "aria-label": s.passwordVisible?'Ocultar senha':'Mostrar senha',
                  "aria-pressed": s.passwordVisible,
                  "aria-controls": "family-password",
                  onClick: $event => (s.passwordVisible=!s.passwordVisible)
                }, _toDisplayString(s.passwordVisible?'Ocultar':'Mostrar'), 9, ["aria-label", "aria-pressed", "onClick"])])]),
                _createElementVNode("button", {
                  class: "btn btn-primary full",
                  disabled: s.busy
                }, [_createTextVNode(_toDisplayString(s.busy?'Autenticando…':'Entrar no portal') + " ", 1), _createElementVNode("span", { "aria-hidden": "true" }, "→")], 8, ["disabled"]),
                _createElementVNode("p", { class: "auth-help muted" }, [_createElementVNode("a", { href: "/family/recuperar-senha" }, "Esqueci minha senha")]),
                _createElementVNode("details", { class: "family-first-access" }, [_createElementVNode("summary", null, "Primeiro acesso?"), _createElementVNode("p", null, "Utilize o convite enviado ao e-mail do seu cadastro. Se precisar de um novo convite, fale com a secretaria da escola.")])
              ], 40, ["onSubmit"]))])]))
        : (_openBlock(), _createElementBlock("div", {
            key: 2,
            class: _normalizeClass(["family-shell", {'family-shell-collapsed':s.sidebarCollapsed}])
          }, [
            (s.menuOpen)
              ? (_openBlock(), _createElementBlock("div", {
                  key: 0,
                  class: "family-shade",
                  onClick: $event => (closeMenu()),
                  "aria-hidden": "true"
                }, null, 8, ["onClick"]))
              : _createCommentVNode("", true),
            _createElementVNode("aside", _mergeProps({
              id: "family-navigation",
              class: "family-sidebar"
            }, _toHandlers(rail.events, true), {
              class: {visible:s.menuOpen},
              "aria-label": "Navegação do portal"
            }), [_createElementVNode("div", { class: "family-sidebar-brand" }, [_createElementVNode("button", {
              id: "family-menu-close",
              class: "icon-button family-menu-close",
              type: "button",
              onClick: $event => (closeMenu()),
              "aria-label": "Fechar menu"
            }, [(_openBlock(), _createElementBlock("svg", {
              class: "ui-icon",
              "aria-hidden": "true"
            }, [_createElementVNode("use", { href: "/ui-icons.svg#close" })]))], 8, ["onClick"]), _createElementVNode("a", {
              href: "/family",
              onClick: _withModifiers($event => (section('overview')), ["prevent"]),
              "aria-label": identity.display_name+' · '+portalName()
            }, [(identity.logo_url && rail.brand.failed!==identity.logo_url)
              ? (_openBlock(), _createElementBlock("img", {
                  key: 0,
                  class: _normalizeClass({'sidebar-brand-wordmark':rail.brand.wide===identity.logo_url}),
                  src: identity.logo_url,
                  alt: "",
                  onLoad: rail.brandLoad,
                  onError: rail.brandError
                }, null, 42, ["src", "onLoad", "onError"]))
              : _createCommentVNode("", true), (!identity.logo_url || rail.brand.failed===identity.logo_url || rail.brand.wide===identity.logo_url)
              ? (_openBlock(), _createElementBlock("span", {
                  key: 1,
                  "aria-hidden": "true",
                  class: "sidebar-brand-mark"
                }, _toDisplayString(initials(identity.short_name)), 1))
              : _createCommentVNode("", true), (!identity.logo_url || rail.brand.failed===identity.logo_url)
              ? (_openBlock(), _createElementBlock("span", {
                  key: 2,
                  "aria-hidden": "true",
                  class: "sidebar-brand-details"
                }, [_createElementVNode("strong", null, _toDisplayString(identity.short_name), 1)]))
              : _createCommentVNode("", true)], 8, ["onClick", "aria-label"])]), _createElementVNode("div", { class: "family-sidebar-scroll" }, [(student()?.academic_authorized!==false)
              ? (_openBlock(), _createElementBlock("nav", {
                  key: 0,
                  "aria-label": "Página inicial"
                }, [_createElementVNode("button", {
                  type: "button",
                  title: "Visão geral",
                  "aria-label": "Visão geral",
                  "aria-current": s.section==='overview'?'page':undefined,
                  onClick: $event => (section('overview'))
                }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true"
                }, [_createElementVNode("use", { href: "/ui-icons.svg#dashboard" })])), _createElementVNode("span", null, "Visão geral")], 8, ["aria-current", "onClick"])]))
              : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(sidebarGroups(), (group) => {
              return (_openBlock(), _createElementBlock("div", {
                key: group.id,
                class: "portal-rail-group"
              }, [_withDirectives(_createElementVNode("button", {
                type: "button",
                class: _normalizeClass(["portal-rail-trigger", {active:group.items.some(item=>item.id===s.section)}]),
                "data-rail-trigger": "",
                "aria-label": group.label,
                title: group.label,
                "aria-controls": group.id,
                "aria-expanded": rail.state.active===group.id
              }, [(_openBlock(), _createElementBlock("svg", {
                class: "ui-icon",
                "aria-hidden": "true"
              }, [_createElementVNode("use", { href: '/ui-icons.svg#'+group.icon }, null, 8, ["href"])]))], 10, ["aria-label", "title", "aria-controls", "aria-expanded"]), [[_vShow, rail.enabled()]]), _withDirectives(_createElementVNode("button", {
                type: "button",
                class: "portal-group-toggle",
                "aria-controls": group.id,
                "aria-expanded": rail.groupOpen(group.id),
                onClick: $event => (rail.toggleGroup(group.id))
              }, [(_openBlock(), _createElementBlock("svg", {
                class: "ui-icon",
                "aria-hidden": "true"
              }, [_createElementVNode("use", { href: '/ui-icons.svg#'+group.icon }, null, 8, ["href"])])), _createTextVNode(_toDisplayString(group.label) + " ", 1), (_openBlock(), _createElementBlock("svg", {
                class: "ui-icon portal-group-chevron",
                "aria-hidden": "true"
              }, [_createElementVNode("use", { href: "/ui-icons.svg#chevron" })]))], 8, ["aria-controls", "aria-expanded", "onClick"]), [[_vShow, !rail.enabled()]]), _withDirectives(_createElementVNode("nav", {
                id: group.id,
                "aria-label": group.label,
                class: "sidebar-flyout",
                popover: rail.enabled()?'manual':undefined,
                "data-rail-open": rail.enabled() && rail.state.active===group.id?'':undefined
              }, [(rail.enabled())
                ? (_openBlock(), _createElementBlock("strong", {
                    key: 0,
                    class: "sidebar-flyout-title"
                  }, _toDisplayString(group.label), 1))
                : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(group.items, (item) => {
                return (_openBlock(), _createElementBlock("button", {
                  key: item.id,
                  type: "button",
                  title: item.label,
                  "aria-label": item.label,
                  "aria-current": s.section===item.id?'page':undefined,
                  onClick: $event => (section(item.id))
                }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true"
                }, [_createElementVNode("use", { href: '/ui-icons.svg#'+tabIcon(item.id) }, null, 8, ["href"])])), _createElementVNode("span", null, _toDisplayString(item.label), 1), (item.id==='students'&&!studentView()&&s.students.length)
                  ? (_openBlock(), _createElementBlock("small", { key: 0 }, _toDisplayString(s.students.length), 1))
                  : _createCommentVNode("", true)], 8, ["title", "aria-label", "aria-current", "onClick"]))
              }), 128))], 8, ["id", "aria-label", "popover", "data-rail-open"]), [[_vShow, rail.groupOpen(group.id)]])]))
            }), 128))]), _createElementVNode("footer", { class: "family-sidebar-footer" }, [_createTextVNode(_toDisplayString(identity.short_name), 1), _createElementVNode("small", null, _toDisplayString(portalName()), 1)])], 16),
            _createElementVNode("button", {
              class: "icon-button family-rail-toggle sidebar-edge-toggle",
              type: "button",
              onClick: toggleSidebar,
              "aria-label": s.sidebarCollapsed?'Expandir menu lateral':'Recolher menu lateral',
              title: s.sidebarCollapsed?'Expandir menu lateral':'Recolher menu lateral',
              "aria-controls": "family-navigation",
              "aria-expanded": !s.sidebarCollapsed
            }, [(_openBlock(), _createElementBlock("svg", {
              class: "ui-icon",
              "aria-hidden": "true"
            }, [_createElementVNode("use", { href: "/ui-icons.svg#sidebar-toggle" })]))], 8, ["onClick", "aria-label", "title", "aria-expanded"]),
            _createElementVNode("div", {
              class: "family-main",
              inert: s.menuOpen?true:undefined
            }, [
              _createElementVNode("header", { class: "family-header" }, [
                _createElementVNode("button", {
                  id: "family-menu-toggle",
                  class: "icon-button family-menu-toggle",
                  type: "button",
                  onClick: openMenu,
                  "aria-label": "Abrir menu",
                  "aria-controls": "family-navigation",
                  "aria-expanded": s.menuOpen
                }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true"
                }, [_createElementVNode("use", { href: "/ui-icons.svg#menu" })]))], 8, ["onClick", "aria-expanded"]),
                _createElementVNode("div", { class: "family-header-school" }, [_createElementVNode("small", null, "INSTITUIÇÃO ATIVA"), (s.account.school_ids.length>1)
                  ? (_openBlock(), _createElementBlock("div", {
                      key: 0,
                      class: "school-switch"
                    }, [_createElementVNode("label", {
                      class: "sr-only",
                      for: "family-school"
                    }, "Instituição"), _createElementVNode("select", {
                      id: "family-school",
                      value: s.schoolId,
                      onChange: selectSchool,
                      disabled: s.busy
                    }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.account.school_ids, (id) => {
                      return (_openBlock(), _createElementBlock("option", {
                        key: id,
                        value: id
                      }, _toDisplayString(s.schools[id]||id), 9, ["value"]))
                    }), 128))], 40, ["value", "onChange", "disabled"])]))
                  : (_openBlock(), _createElementBlock("strong", { key: 1 }, _toDisplayString(identity.display_name || s.schools[s.schoolId]), 1))]),
                _createElementVNode("div", { class: "family-account" }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(s.account.name), 1), _createElementVNode("small", null, _toDisplayString(s.account.role==='student'?'Aluno':'Responsável'), 1)]), _createElementVNode("span", {
                  class: "family-avatar",
                  "aria-hidden": "true"
                }, _toDisplayString(initials(s.account.name)), 1)]),
                _createElementVNode("button", {
                  type: "button",
                  class: "icon-button",
                  onClick: logout,
                  disabled: s.busy,
                  "aria-label": "Sair do portal",
                  title: "Sair"
                }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true"
                }, [_createElementVNode("use", { href: "/ui-icons.svg#logout" })]))], 8, ["onClick", "disabled"])
              ]),
              (s.tabs.length)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 0,
                    class: "work-tabs family-work-tabs"
                  }, [_createElementVNode("div", {
                    class: "work-tabs-list",
                    role: "tablist",
                    "aria-label": "Tarefas abertas",
                    onKeydown: tabKeys
                  }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.tabs, (id) => {
                    return (_openBlock(), _createElementBlock("div", {
                      key: id,
                      class: _normalizeClass(["work-tab", {current:id===s.section}])
                    }, [_createElementVNode("button", {
                      type: "button",
                      role: "tab",
                      id: 'family-tab-'+id,
                      "aria-selected": id===s.section,
                      tabindex: id===s.section?0:-1,
                      "aria-controls": "family-view",
                      title: id===s.tabs[0] && s.tabs.length>1?'Duplo clique para fechar as outras guias':undefined,
                      onClick: $event => (section(id,'',false)),
                      onDblclick: $event => (id===s.tabs[0] && closeTabs())
                    }, [(_openBlock(), _createElementBlock("svg", {
                      class: "ui-icon",
                      "aria-hidden": "true",
                      focusable: "false"
                    }, [_createElementVNode("use", { href: '/ui-icons.svg#'+tabIcon(id) }, null, 8, ["href"])])), _createElementVNode("span", null, _toDisplayString(title(id)), 1)], 40, ["id", "aria-selected", "tabindex", "title", "onClick", "onDblclick"]), (id!==s.tabs[0])
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          class: "work-tab-close",
                          type: "button",
                          "aria-label": 'Fechar guia '+title(id),
                          onClick: $event => (closeTabs(id))
                        }, [(_openBlock(), _createElementBlock("svg", {
                          class: "ui-icon",
                          "aria-hidden": "true",
                          focusable: "false"
                        }, [_createElementVNode("use", { href: "/ui-icons.svg#close" })]))], 8, ["aria-label", "onClick"]))
                      : _createCommentVNode("", true)], 2))
                  }), 128))], 40, ["onKeydown"]), (s.tabs.length>1)
                    ? (_openBlock(), _createElementBlock("button", {
                        key: 0,
                        type: "button",
                        class: "icon-button family-close-others",
                        "aria-label": "Fechar outras guias",
                        title: "Fechar outras guias",
                        onClick: $event => (closeTabs())
                      }, [(_openBlock(), _createElementBlock("svg", {
                        class: "ui-icon",
                        "aria-hidden": "true"
                      }, [_createElementVNode("use", { href: "/ui-icons.svg#close-tabs" })]))], 8, ["onClick"]))
                    : _createCommentVNode("", true)]))
                : _createCommentVNode("", true),
              _createElementVNode("main", {
                id: "family-content",
                class: "family-content"
              }, [_createElementVNode("div", {
                id: "family-view",
                role: "tabpanel",
                "aria-labelledby": s.tabs.length?'family-tab-'+s.section:'family-title'
              }, [
                (operator.open)
                  ? (_openBlock(), _createElementBlock("section", { key: 0 }, [(_openBlock(), _createBlock(_component_assistant_operator, {
                      docked: "",
                      close: ()=>{operator.open=false},
                      key: s.schoolId,
                      root: '/schools/'+s.schoolId,
                      transport: request,
                      download: download,
                      label: "Portal · instituição ativa"
                    }, null, 8, ["close", "root", "transport", "download"]))]))
                  : _createCommentVNode("", true),
                _createElementVNode("div", { class: "page-header" }, [_createElementVNode("div", null, [_createElementVNode("p", { class: "breadcrumb" }, _toDisplayString(portalName()) + " / " + _toDisplayString(title()), 1), _createElementVNode("h1", {
                  id: "family-title",
                  tabindex: "-1"
                }, _toDisplayString(title()), 1)]), _createElementVNode("button", {
                  class: "btn btn-secondary",
                  type: "button",
                  onClick: refreshWorkspace,
                  disabled: s.busy
                }, _toDisplayString(s.busy?'Atualizando…':'Atualizar'), 9, ["onClick", "disabled"])]),
                (s.error)
                  ? (_openBlock(), _createElementBlock("p", {
                      key: 1,
                      class: "alert error",
                      role: "alert"
                    }, _toDisplayString(s.error), 1))
                  : _createCommentVNode("", true),
                (s.busy)
                  ? (_openBlock(), _createElementBlock("p", {
                      key: 2,
                      class: "loading-strip",
                      role: "status"
                    }, "Atualizando os dados do portal…"))
                  : _createCommentVNode("", true),
                _createElementVNode("div", { class: "family-context" }, [(s.section!=='webmail' && s.students.length && (!studentView() || s.students.length>1))
                  ? (_openBlock(), _createElementBlock("div", {
                      key: 0,
                      class: "field"
                    }, [_createElementVNode("label", { for: "family-student" }, _toDisplayString(studentView()?'Aluno':'Você está acompanhando'), 1), _createElementVNode("select", {
                      id: "family-student",
                      value: s.studentId,
                      onChange: selectStudent,
                      disabled: s.busy
                    }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.students, (item) => {
                      return (_openBlock(), _createElementBlock("option", {
                        key: item.id,
                        value: item.id
                      }, _toDisplayString(item.name), 9, ["value"]))
                    }), 128))], 40, ["value", "onChange", "disabled"])]))
                  : _createCommentVNode("", true)]),
                (isOpen('webmail') && mail.state.available)
                  ? _withDirectives((_openBlock(), _createBlock(_component_portal_mail, {
                      key: s.schoolId+':'+s.studentId,
                      "school-id": s.schoolId,
                      request: mail.request
                    }, null, 8, ["school-id", "request"])), [[_vShow, s.section==='webmail']])
                  : _createCommentVNode("", true),
                (s.contextError && s.section!=='webmail')
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 4,
                      class: "panel family-empty"
                    }, [_createElementVNode("h2", null, "Não foi possível carregar seu vínculo"), _createElementVNode("p", null, "Confira a instituição selecionada e tente atualizar. Se o problema continuar, procure a secretaria.")]))
                  : (_openBlock(), _createElementBlock(_Fragment, { key: 5 }, [
                      (s.section==='workshops' && s.studentId)
                        ? (_openBlock(), _createBlock(_component_workshop_panel, {
                            area: "family",
                            key: [s.schoolId,s.studentId].join(':'),
                            "school-id": s.schoolId,
                            "student-id": s.studentId,
                            download: download,
                            campaign: workshopCampaign,
                            request: mail.request
                          }, null, 8, ["school-id", "student-id", "download", "campaign", "request"]))
                        : _createCommentVNode("", true),
                      (s.section==='overview')
                        ? (_openBlock(), _createElementBlock("section", {
                            key: 1,
                            class: "family-overview"
                          }, [
                            _createElementVNode("section", { class: "welcome-card" }, [_createElementVNode("div", null, [
                              _createElementVNode("p", { class: "eyebrow" }, "ACOMPANHAMENTO ESCOLAR"),
                              _createElementVNode("h2", null, "Olá, " + _toDisplayString(s.account.name.split(' ')[0]) + ".", 1),
                              (activeEnrollments().length)
                                ? (_openBlock(), _createElementBlock("p", {
                                    key: 0,
                                    class: "family-class-summary"
                                  }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(activeEnrollments(), (item) => {
                                    return (_openBlock(), _createElementBlock("span", { key: item.id }, _toDisplayString(item.class_name) + " · " + _toDisplayString(item.year_name), 1))
                                  }), 128))]))
                                : (student())
                                  ? (_openBlock(), _createElementBlock("p", {
                                      key: 1,
                                      class: "muted"
                                    }, _toDisplayString(studentView()?'Nenhuma matrícula ativa no momento.':'O aluno selecionado está sem matrícula ativa.'), 1))
                                  : _createCommentVNode("", true),
                              (student())
                                ? (_openBlock(), _createElementBlock("div", {
                                    key: 2,
                                    class: "actions"
                                  }, [_createElementVNode("button", {
                                    class: "btn btn-primary",
                                    onClick: $event => (section('academic'))
                                  }, "Consultar boletim", 8, ["onClick"]), _createElementVNode("button", {
                                    class: "btn btn-secondary",
                                    onClick: $event => (section('materials'))
                                  }, "Ver atividades", 8, ["onClick"])]))
                                : _createCommentVNode("", true)
                            ])]),
                            (student())
                              ? (_openBlock(), _createElementBlock("div", {
                                  key: 0,
                                  class: "stats-grid portal-stats"
                                }, [
                                  (!studentView())
                                    ? (_openBlock(), _createElementBlock("button", {
                                        key: 0,
                                        class: "stat-card",
                                        onClick: $event => (section('students'))
                                      }, [
                                        _createElementVNode("span", null, "Alunos vinculados"),
                                        _createElementVNode("i", { "aria-hidden": "true" }, [(_openBlock(), _createElementBlock("svg", {
                                          class: "ui-icon",
                                          "aria-hidden": "true"
                                        }, [_createElementVNode("use", { href: "/ui-icons.svg#students" })]))]),
                                        _createElementVNode("strong", null, _toDisplayString(s.students.length), 1),
                                        _createElementVNode("small", null, "Ver cadastros escolares")
                                      ], 8, ["onClick"]))
                                    : _createCommentVNode("", true),
                                  _createElementVNode("button", {
                                    class: "stat-card",
                                    onClick: $event => (section('academic'))
                                  }, [
                                    _createElementVNode("span", null, "Matrículas ativas"),
                                    _createElementVNode("i", { "aria-hidden": "true" }, [(_openBlock(), _createElementBlock("svg", {
                                      class: "ui-icon",
                                      "aria-hidden": "true"
                                    }, [_createElementVNode("use", { href: "/ui-icons.svg#academic" })]))]),
                                    _createElementVNode("strong", null, _toDisplayString(activeEnrollments().length), 1),
                                    _createElementVNode("small", null, "Consultar vida escolar")
                                  ], 8, ["onClick"]),
                                  _createElementVNode("button", {
                                    class: "stat-card",
                                    onClick: $event => (section('documents'))
                                  }, [
                                    _createElementVNode("span", null, "Documentos pendentes"),
                                    _createElementVNode("i", { "aria-hidden": "true" }, [(_openBlock(), _createElementBlock("svg", {
                                      class: "ui-icon",
                                      "aria-hidden": "true"
                                    }, [_createElementVNode("use", { href: "/ui-icons.svg#documents" })]))]),
                                    _createElementVNode("strong", null, _toDisplayString(student().document_pendencies ? pendingDocuments().length : '—'), 1),
                                    _createElementVNode("small", null, "Conferir documentação")
                                  ], 8, ["onClick"]),
                                  (student().financial_authorized)
                                    ? (_openBlock(), _createElementBlock("button", {
                                        key: 1,
                                        class: "stat-card",
                                        onClick: $event => (section('finance'))
                                      }, [
                                        _createElementVNode("span", null, "Financeiro"),
                                        _createElementVNode("i", { "aria-hidden": "true" }, [(_openBlock(), _createElementBlock("svg", {
                                          class: "ui-icon",
                                          "aria-hidden": "true"
                                        }, [_createElementVNode("use", { href: "/ui-icons.svg#billing" })]))]),
                                        _createElementVNode("strong", { class: "family-stat-word" }, _toDisplayString(s.financeError?'Indisponível':!s.financeLoaded?'Carregando':s.financeOverdue?s.financeOverdue+' vencida(s)':'Sem vencidas'), 1),
                                        _createElementVNode("small", null, "Consultar cobranças")
                                      ], 8, ["onClick"]))
                                    : _createCommentVNode("", true)
                                ]))
                              : _createCommentVNode("", true),
                            (student() && student().academic_authorized!==false)
                              ? (_openBlock(), _createElementBlock("section", {
                                  key: 1,
                                  class: "panel",
                                  "aria-labelledby": "family-recent-materials"
                                }, [_createElementVNode("header", { class: "panel-header" }, [_createElementVNode("h2", { id: "family-recent-materials" }, "Atividades recentes"), _createElementVNode("button", {
                                  class: "link-button",
                                  onClick: $event => (section('materials'))
                                }, "Ver todas as atividades →", 8, ["onClick"])]), (recentMaterials.loading)
                                  ? (_openBlock(), _createElementBlock("p", {
                                      key: 0,
                                      role: "status",
                                      class: "family-empty"
                                    }, "Carregando atividades…"))
                                  : (recentMaterials.error)
                                    ? (_openBlock(), _createElementBlock("div", {
                                        key: 1,
                                        class: "family-empty"
                                      }, [_createElementVNode("p", { role: "alert" }, _toDisplayString(recentMaterials.error), 1), _createElementVNode("button", {
                                        class: "btn btn-secondary",
                                        onClick: loadRecentMaterials
                                      }, "Tentar novamente", 8, ["onClick"])]))
                                    : (!recentMaterials.items.length)
                                      ? (_openBlock(), _createElementBlock("p", {
                                          key: 2,
                                          class: "family-empty"
                                        }, "Nenhuma atividade publicada para este aluno ou sua turma."))
                                      : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(recentMaterials.items, (item) => {
                                  return (_openBlock(), _createElementBlock("article", {
                                    key: item.id,
                                    class: "family-post"
                                  }, [(_openBlock(), _createElementBlock("svg", {
                                    class: "ui-icon",
                                    "aria-hidden": "true"
                                  }, [_createElementVNode("use", { href: "/ui-icons.svg#documents" })])), _createElementVNode("div", null, [_createElementVNode("button", {
                                    class: "family-post-title",
                                    onClick: $event => (section('materials',item.id))
                                  }, _toDisplayString(item.title), 9, ["onClick"]), _createElementVNode("p", null, [_createTextVNode(_toDisplayString(item.kind) + " · ", 1), _createElementVNode("time", { datetime: item.created_at }, _toDisplayString(date(item.created_at)), 9, ["datetime"])])])]))
                                }), 128))]))
                              : _createCommentVNode("", true),
                            (s.overviewFeedError)
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 2,
                                  role: "alert",
                                  class: "alert error"
                                }, _toDisplayString(s.overviewFeedError), 1))
                              : _createCommentVNode("", true),
                            _createElementVNode("div", { class: "dashboard-grid" }, [_createElementVNode("section", { class: "panel" }, [_createElementVNode("div", { class: "panel-header" }, [_createElementVNode("h2", null, "Comunicados da escola"), _createElementVNode("button", {
                              class: "link-button",
                              onClick: $event => (section('news'))
                            }, "Ver todos →", 8, ["onClick"])]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.news, (post) => {
                              return (_openBlock(), _createElementBlock("article", {
                                key: post.id,
                                class: "family-post"
                              }, [(_openBlock(), _createElementBlock("svg", {
                                class: "ui-icon",
                                "aria-hidden": "true"
                              }, [_createElementVNode("use", { href: "/ui-icons.svg#bell" })])), _createElementVNode("div", null, [_createElementVNode("button", {
                                class: "family-post-title",
                                onClick: $event => (openPost(post))
                              }, _toDisplayString(post.title), 9, ["onClick"]), _createElementVNode("p", null, _toDisplayString(post.summary), 1), _createElementVNode("small", null, _toDisplayString(date(post.publish_at)), 1)])]))
                            }), 128)), (!s.news.length&&!s.overviewFeedError)
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 0,
                                  class: "family-empty"
                                }, "Nenhum comunicado publicado para seu acesso."))
                              : _createCommentVNode("", true)]), _createElementVNode("section", { class: "panel" }, [
                              _createElementVNode("div", { class: "panel-header" }, [_createElementVNode("h2", null, "Acompanhamento escolar")]),
                              _createElementVNode("div", { class: "family-attention" }, [_createElementVNode("h3", null, "Secretaria"), _createElementVNode("button", {
                                class: "link-button",
                                onClick: $event => (section('support'))
                              }, "Falar com a escola →", 8, ["onClick"])]),
                              (student())
                                ? (_openBlock(), _createElementBlock("div", {
                                    key: 0,
                                    class: "family-attention"
                                  }, [_createElementVNode("h3", null, "Documentação escolar"), _createElementVNode("p", null, _toDisplayString(!student()?'Nenhum aluno vinculado.':!student().document_pendencies?'Consulta de pendências indisponível.':pendingDocuments().length?pendingDocuments().length+' documento(s) precisam de atenção.':'Nenhuma pendência documental registrada.'), 1), _createElementVNode("button", {
                                    class: "link-button",
                                    onClick: $event => (section('documents'))
                                  }, "Consultar documentos →", 8, ["onClick"])]))
                                : _createCommentVNode("", true),
                              (student()?.financial_authorized)
                                ? (_openBlock(), _createElementBlock("div", {
                                    key: 1,
                                    class: "family-attention"
                                  }, [_createElementVNode("h3", null, "Mensalidades"), _createElementVNode("p", null, _toDisplayString(s.financeError?'Não foi possível consultar as cobranças.':!s.financeLoaded?'Carregando cobranças…':s.financeOverdue?s.financeOverdue+' cobrança(s) marcada(s) como vencida(s).':'Nenhuma cobrança marcada como vencida.'), 1), _createElementVNode("button", {
                                    class: "link-button",
                                    onClick: $event => (section('finance'))
                                  }, "Consultar financeiro →", 8, ["onClick"])]))
                                : _createCommentVNode("", true)
                            ])]),
                            _createElementVNode("section", { class: "panel" }, [_createElementVNode("div", { class: "panel-header" }, [_createElementVNode("h2", null, "Próximos compromissos"), _createElementVNode("button", {
                              class: "link-button",
                              onClick: $event => (section('agenda'))
                            }, "Ver agenda →", 8, ["onClick"])]), _createElementVNode("div", { class: "family-events" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.events, (post) => {
                              return (_openBlock(), _createElementBlock("article", {
                                key: post.id,
                                class: "family-post"
                              }, [(_openBlock(), _createElementBlock("svg", {
                                class: "ui-icon",
                                "aria-hidden": "true"
                              }, [_createElementVNode("use", { href: "/ui-icons.svg#clock" })])), _createElementVNode("div", null, [_createElementVNode("button", {
                                class: "family-post-title",
                                onClick: $event => (openPost(post))
                              }, _toDisplayString(post.title), 9, ["onClick"]), _createElementVNode("p", null, _toDisplayString(date(post.event_start)), 1), (post.location)
                                ? (_openBlock(), _createElementBlock("small", { key: 0 }, _toDisplayString(post.location), 1))
                                : _createCommentVNode("", true)])]))
                            }), 128))]), (!s.events.length&&!s.overviewFeedError)
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 0,
                                  class: "family-empty"
                                }, "Nenhum próximo compromisso publicado."))
                              : _createCommentVNode("", true)])
                          ]))
                        : _createCommentVNode("", true),
                      (s.section==='students')
                        ? (_openBlock(), _createElementBlock("section", {
                            key: 2,
                            class: "family-student-cards"
                          }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.students, (item) => {
                            return (_openBlock(), _createElementBlock("article", {
                              key: item.id,
                              class: "panel family-student-card"
                            }, [
                              _createElementVNode("span", {
                                class: "family-avatar",
                                "aria-hidden": "true"
                              }, _toDisplayString(initials(item.name)), 1),
                              _createElementVNode("h2", null, _toDisplayString(item.name), 1),
                              _createElementVNode("p", { class: "muted" }, "Código " + _toDisplayString(item.number), 1),
                              (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(item.enrollments, (enrollment) => {
                                return (_openBlock(), _createElementBlock("p", { key: enrollment.id }, _toDisplayString(enrollment.class_name) + " · " + _toDisplayString(enrollment.year_name) + " · " + _toDisplayString(label(enrollment.status)), 1))
                              }), 128)),
                              (!item.enrollments.length)
                                ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Nenhuma matrícula disponível."))
                                : _createCommentVNode("", true),
                              _createElementVNode("button", {
                                class: "btn btn-primary",
                                onClick: $event => (chooseStudent(item.id)),
                                disabled: s.busy
                              }, _toDisplayString(studentView()?'Ver minha vida escolar':'Acompanhar aluno') + " →", 9, ["onClick", "disabled"])
                            ]))
                          }), 128))]))
                        : _createCommentVNode("", true),
                      (!s.students.length&&['overview','students','academic','documents','finance','materials','absences'].includes(s.section))
                        ? (_openBlock(), _createElementBlock("section", {
                            key: 3,
                            class: "panel family-empty"
                          }, [_createElementVNode("h2", null, "Nenhum aluno disponível"), _createElementVNode("p", null, "A escola precisa vincular seu cadastro ao aluno e autorizar seu perfil. Um vínculo inativo não permite consultas.")]))
                        : _createCommentVNode("", true),
                      (student())
                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 4 }, [
                            (s.section==='supplies' && student()?.academic_authorized!==false)
                              ? (_openBlock(), _createBlock(_component_operation_portal, {
                                  key: s.schoolId+':'+s.studentId,
                                  id: s.studentId,
                                  mode: "supplies"
                                }, null, 8, ["id"]))
                              : _createCommentVNode("", true),
                            (s.section==='materials')
                              ? (_openBlock(), _createElementBlock("section", {
                                  key: 1,
                                  class: "panel family-detail-panel"
                                }, [_createElementVNode("h2", null, "Materiais de " + _toDisplayString(student().name), 1), (schoolwork.materialNotice)
                                  ? (_openBlock(), _createElementBlock("p", {
                                      key: 0,
                                      class: "alert",
                                      role: "status"
                                    }, _toDisplayString(schoolwork.materialNotice), 1))
                                  : _createCommentVNode("", true), (schoolwork.loading)
                                  ? (_openBlock(), _createElementBlock("p", {
                                      key: 1,
                                      role: "status"
                                    }, "Carregando atividades…"))
                                  : (schoolwork.error)
                                    ? (_openBlock(), _createElementBlock("p", {
                                        key: 2,
                                        class: "alert error",
                                        role: "alert"
                                      }, [_createTextVNode(_toDisplayString(schoolwork.error) + " ", 1), _createElementVNode("button", {
                                        type: "button",
                                        class: "link-button",
                                        onClick: loadSchoolwork
                                      }, "Tentar novamente", 8, ["onClick"])]))
                                    : (!schoolwork.materials.length)
                                      ? (_openBlock(), _createElementBlock("p", { key: 3 }, "Nenhuma atividade publicada para este aluno ou sua turma."))
                                      : (_openBlock(), _createElementBlock(_Fragment, { key: 4 }, [_createElementVNode("label", { class: "field family-material-search" }, [_createTextVNode("Buscar atividade"), _withDirectives(_createElementVNode("input", {
                                          type: "search",
                                          "onUpdate:modelValue": $event => ((schoolwork.filter) = $event),
                                          placeholder: "Título ou conteúdo"
                                        }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, schoolwork.filter]])]), (!visibleMaterials().length)
                                          ? (_openBlock(), _createElementBlock("p", {
                                              key: 0,
                                              role: "status"
                                            }, "Nenhuma atividade corresponde à busca."))
                                          : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(visibleMaterials(), (item) => {
                                          return (_openBlock(), _createElementBlock("article", {
                                            key: item.id,
                                            class: "family-detail-panel"
                                          }, [
                                            _createElementVNode("small", null, _toDisplayString(item.kind) + " · " + _toDisplayString(item.enrollment_id?'Individual':'Toda a turma'), 1),
                                            _createElementVNode("h3", {
                                              id: 'material-'+item.id,
                                              tabindex: "-1"
                                            }, _toDisplayString(item.title), 9, ["id"]),
                                            _createElementVNode("p", { class: "preserve" }, _toDisplayString(item.body), 1),
                                            _createElementVNode("button", {
                                              class: "btn btn-secondary",
                                              onClick: $event => (run(()=>download('/family/students/'+s.studentId+'/materials/'+item.id+'/print.pdf','material-escolar.pdf')))
                                            }, "Baixar para imprimir", 8, ["onClick"])
                                          ]))
                                        }), 128))], 64))]))
                              : _createCommentVNode("", true),
                            (isOpen('absences') && s.account.role==='guardian')
                              ? _withDirectives((_openBlock(), _createElementBlock("section", {
                                  key: 'absence-'+s.studentId,
                                  class: "panel family-detail-panel"
                                }, [
                                  _createElementVNode("h2", null, "Justificar ausência de " + _toDisplayString(student().name), 1),
                                  _createElementVNode("form", {
                                    class: "x-form",
                                    onSubmit: _withModifiers(submitAbsence, ["prevent"])
                                  }, [_createElementVNode("fieldset", {
                                    class: "portal-fieldset",
                                    disabled: s.busy
                                  }, [
                                    _createElementVNode("label", null, [_createTextVNode("Data da ausência"), _withDirectives(_createElementVNode("input", {
                                      type: "date",
                                      "onUpdate:modelValue": $event => ((schoolwork.day) = $event),
                                      required: ""
                                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, schoolwork.day]])]),
                                    _createElementVNode("label", null, [_createTextVNode("Motivo"), _withDirectives(_createElementVNode("textarea", {
                                      rows: "3",
                                      "onUpdate:modelValue": $event => ((schoolwork.reason) = $event),
                                      required: "",
                                      minlength: "2",
                                      maxlength: "2000"
                                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, schoolwork.reason]])]),
                                    _createElementVNode("label", null, [_createTextVNode("Atestado ou comprovante (opcional)"), (_openBlock(), _createElementBlock("input", {
                                      type: "file",
                                      key: schoolwork.fileVersion,
                                      accept: ".pdf,.png,.jpg,.jpeg",
                                      onChange: pickEvidence
                                    }, null, 40, ["onChange"]))]),
                                    _createElementVNode("p", { class: "muted" }, "Se o órgão emissor oferecer assinatura digital, QR Code ou código de verificação, prefira o documento original. A autenticação é opcional. Você também pode entregar o comprovante na Secretaria."),
                                    _createElementVNode("button", { class: "btn btn-primary" }, "Enviar à Secretaria")
                                  ], 8, ["disabled"])], 40, ["onSubmit"]),
                                  (schoolwork.receipt)
                                    ? (_openBlock(), _createElementBlock("p", {
                                        key: 0,
                                        class: "alert success",
                                        role: "status"
                                      }, "Recebido pela Secretaria. Protocolo " + _toDisplayString(schoolwork.receipt) + ".", 1))
                                    : _createCommentVNode("", true),
                                  _createElementVNode("h3", null, "Meus protocolos"),
                                  (schoolwork.loading)
                                    ? (_openBlock(), _createElementBlock("p", {
                                        key: 1,
                                        role: "status"
                                      }, "Carregando protocolos…"))
                                    : (schoolwork.error)
                                      ? (_openBlock(), _createElementBlock("p", {
                                          key: 2,
                                          class: "alert error",
                                          role: "alert"
                                        }, [_createTextVNode(_toDisplayString(schoolwork.error) + " ", 1), _createElementVNode("button", {
                                          type: "button",
                                          class: "link-button",
                                          onClick: loadSchoolwork
                                        }, "Tentar novamente", 8, ["onClick"])]))
                                      : (!schoolwork.absences.length)
                                        ? (_openBlock(), _createElementBlock("p", { key: 3 }, "Nenhuma justificativa enviada por você para este aluno."))
                                        : (_openBlock(true), _createElementBlock(_Fragment, { key: 4 }, _renderList(schoolwork.absences, (item) => {
                                            return (_openBlock(), _createElementBlock("article", {
                                              class: "family-line",
                                              key: item.number
                                            }, [_createElementVNode("strong", null, _toDisplayString(item.number), 1), _createElementVNode("span", null, _toDisplayString(date(item.absence_date)) + " · " + _toDisplayString(label(item.status)), 1)]))
                                          }), 128))
                                ])), [[_vShow, s.section==='absences']])
                              : _createCommentVNode("", true),
                            (isOpen('academic'))
                              ? _withDirectives((_openBlock(), _createElementBlock("section", { key: 3 }, [(_openBlock(), _createBlock(_component_learning_portal, {
                                  identity: identity,
                                  key: s.schoolId+':'+s.studentId,
                                  request: request,
                                  download: download,
                                  "school-id": s.schoolId,
                                  "student-id": s.studentId
                                }, null, 8, ["identity", "request", "download", "school-id", "student-id"]))], 512)), [[_vShow, s.section==='academic']])
                              : _createCommentVNode("", true),
                            (s.section==='documents')
                              ? (_openBlock(), _createElementBlock("section", {
                                  key: 4,
                                  class: "panel family-detail-panel"
                                }, [
                                  _createElementVNode("h2", null, "Documentos de " + _toDisplayString(student().name), 1),
                                  _createElementVNode("h3", null, "Pendências atuais"),
                                  (!student().document_pendencies)
                                    ? (_openBlock(), _createElementBlock("p", {
                                        key: 0,
                                        role: "status"
                                      }, "Consulta de pendências indisponível. Atualize o portal ou consulte a Secretaria."))
                                    : (!pendingDocuments().length)
                                      ? (_openBlock(), _createElementBlock("p", { key: 1 }, "Nenhuma pendência documental registrada."))
                                      : _createCommentVNode("", true),
                                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(pendingDocuments(), (item) => {
                                    return (_openBlock(), _createElementBlock("article", {
                                      key: item.document_type_id,
                                      class: "family-line"
                                    }, [_createElementVNode("strong", null, _toDisplayString(item.name), 1), _createElementVNode("span", null, _toDisplayString(item.status==='received'?'Aguardando análise da escola':label(item.status)), 1)]))
                                  }), 128)),
                                  _createElementVNode("h3", null, "Histórico de documentos"),
                                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(student().documents, (file) => {
                                    return (_openBlock(), _createElementBlock("article", {
                                      key: file.id,
                                      class: "family-line"
                                    }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(file.type_name), 1), _createElementVNode("p", null, _toDisplayString(label(file.status)), 1)]), (file.file_id)
                                      ? (_openBlock(), _createElementBlock("button", {
                                          key: 0,
                                          class: "btn btn-secondary",
                                          onClick: $event => (document(file)),
                                          disabled: s.busy
                                        }, "Baixar documento", 8, ["onClick", "disabled"]))
                                      : _createCommentVNode("", true)]))
                                  }), 128)),
                                  (!student().documents.length)
                                    ? (_openBlock(), _createElementBlock("p", {
                                        key: 2,
                                        class: "family-empty"
                                      }, "Nenhum documento disponível."))
                                    : _createCommentVNode("", true)
                                ]))
                              : _createCommentVNode("", true),
                            (isOpen('finance'))
                              ? _withDirectives((_openBlock(), _createElementBlock("section", {
                                  key: 5,
                                  class: "panel family-detail-panel"
                                }, [_createElementVNode("h2", null, "Financeiro de " + _toDisplayString(student().name), 1), (!student().financial_authorized)
                                  ? (_openBlock(), _createElementBlock("p", {
                                      key: 0,
                                      class: "family-empty"
                                    }, "Seu vínculo não autoriza a consulta financeira. Procure a escola se precisar revisar esta permissão."))
                                  : (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
                                      (s.financeError)
                                        ? (_openBlock(), _createElementBlock("p", {
                                            key: 0,
                                            class: "alert error",
                                            role: "alert"
                                          }, [_createTextVNode(_toDisplayString(s.financeError) + " ", 1), _createElementVNode("button", {
                                            type: "button",
                                            class: "link-button",
                                            onClick: $event => (run(()=>finance(s.financePage)))
                                          }, "Tentar novamente", 8, ["onClick"])]))
                                        : (!s.financeLoaded)
                                          ? (_openBlock(), _createElementBlock("p", {
                                              key: 1,
                                              role: "status"
                                            }, "Carregando cobranças…"))
                                          : _createCommentVNode("", true),
                                      (s.section==='finance' && student()?.financial_authorized)
                                        ? (_openBlock(), _createBlock(_component_operation_portal, {
                                            key: s.schoolId+':'+s.studentId,
                                            id: s.studentId,
                                            mode: "finance"
                                          }, null, 8, ["id"]))
                                        : _createCommentVNode("", true),
                                      (s.financeNote)
                                        ? (_openBlock(), _createElementBlock("p", {
                                            key: 3,
                                            class: "muted"
                                          }, _toDisplayString(s.financeNote), 1))
                                        : _createCommentVNode("", true),
                                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.charges, (charge) => {
                                        return (_openBlock(), _createElementBlock("article", {
                                          key: charge.id,
                                          class: "family-charge"
                                        }, [
                                          _createElementVNode("header", { class: "family-charge-header" }, [_createElementVNode("div", null, [_createElementVNode("h3", null, _toDisplayString(charge.description), 1), _createElementVNode("p", null, "Vencimento em " + _toDisplayString(date(charge.due_on)) + " · " + _toDisplayString(chargeStatus(charge)), 1), (paymentKinds[charge.billing_type] || paymentSources[charge.payment_source])
                                            ? (_openBlock(), _createElementBlock("small", { key: 0 }, _toDisplayString([paymentKinds[charge.billing_type],paymentSources[charge.payment_source]].filter(Boolean).join(' · ')), 1))
                                            : _createCommentVNode("", true)]), _createElementVNode("strong", null, _toDisplayString(money(charge.amount)), 1)]),
                                          (charge.has_payment_documents)
                                            ? (_openBlock(), _createElementBlock("button", {
                                                key: 0,
                                                type: "button",
                                                class: "btn btn-secondary",
                                                "aria-expanded": documentsPanel.chargeId===charge.id,
                                                "aria-controls": documentsPanel.chargeId===charge.id?'charge-documents-'+charge.id:undefined,
                                                onClick: $event => (showChargeDocuments(charge))
                                              }, _toDisplayString(documentsPanel.chargeId===charge.id?'Fechar documentos da cobrança':'Consultar documentos da cobrança'), 9, ["aria-expanded", "aria-controls", "onClick"]))
                                            : _createCommentVNode("", true),
                                          (documentsPanel.chargeId===charge.id)
                                            ? (_openBlock(), _createElementBlock("section", {
                                                key: 1,
                                                id: 'charge-documents-'+charge.id,
                                                class: "family-charge-documents",
                                                "aria-label": 'Documentos de '+charge.description
                                              }, [(documentsPanel.loading)
                                                ? (_openBlock(), _createElementBlock("p", {
                                                    key: 0,
                                                    role: "status"
                                                  }, "Consultando documentos…"))
                                                : (documentsPanel.error)
                                                  ? (_openBlock(), _createElementBlock("p", {
                                                      key: 1,
                                                      class: "alert error",
                                                      role: "alert"
                                                    }, [_createTextVNode(_toDisplayString(documentsPanel.error) + " ", 1), _createElementVNode("button", {
                                                      type: "button",
                                                      class: "link-button",
                                                      onClick: $event => (showChargeDocuments(charge,true))
                                                    }, "Tentar novamente", 8, ["onClick"])]))
                                                  : (documentsPanel.data)
                                                    ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [
                                                        (documentsPanel.data.invoice_url||documentsPanel.data.bank_slip_url)
                                                          ? (_openBlock(), _createElementBlock("div", {
                                                              key: 0,
                                                              class: "actions"
                                                            }, [(documentsPanel.data.invoice_url)
                                                              ? (_openBlock(), _createElementBlock("a", {
                                                                  key: 0,
                                                                  class: "btn btn-secondary",
                                                                  href: documentsPanel.data.invoice_url,
                                                                  target: "_blank",
                                                                  rel: "noopener noreferrer"
                                                                }, "Abrir fatura ↗", 8, ["href"]))
                                                              : _createCommentVNode("", true), (documentsPanel.data.bank_slip_url)
                                                              ? (_openBlock(), _createElementBlock("a", {
                                                                  key: 1,
                                                                  class: "btn btn-secondary",
                                                                  href: documentsPanel.data.bank_slip_url,
                                                                  target: "_blank",
                                                                  rel: "noopener noreferrer"
                                                                }, "Abrir boleto ↗", 8, ["href"]))
                                                              : _createCommentVNode("", true)]))
                                                          : _createCommentVNode("", true),
                                                        (_openBlock(true), _createElementBlock(_Fragment, null, _renderList([{key:'pix_copy_paste',label:'Pix copia e cola'},{key:'identification_field',label:'Linha digitável'},{key:'bar_code',label:'Código de barras'}], (field) => {
                                                          return (_openBlock(), _createElementBlock(_Fragment, { key: field.key }, [(documentsPanel.data[field.key])
                                                            ? (_openBlock(), _createElementBlock("div", {
                                                                key: 0,
                                                                class: "family-charge-code"
                                                              }, [_createElementVNode("label", { for: field.key+'-'+charge.id }, _toDisplayString(field.label), 9, ["for"]), _createElementVNode("input", {
                                                                id: field.key+'-'+charge.id,
                                                                value: documentsPanel.data[field.key],
                                                                readonly: "",
                                                                autocomplete: "off",
                                                                spellcheck: "false"
                                                              }, null, 8, ["id", "value"]), _createElementVNode("button", {
                                                                type: "button",
                                                                class: "btn btn-secondary",
                                                                onClick: $event => (copyChargeCode(field.key+'-'+charge.id)),
                                                                "aria-label": 'Copiar '+field.label
                                                              }, "Copiar", 8, ["onClick", "aria-label"])]))
                                                            : _createCommentVNode("", true)], 64))
                                                        }), 128)),
                                                        (documentsPanel.data.pix_copy_paste&&documentsPanel.data.pix_expires_at)
                                                          ? (_openBlock(), _createElementBlock("p", { key: 1 }, "Validade do Pix: " + _toDisplayString(date(documentsPanel.data.pix_expires_at)), 1))
                                                          : _createCommentVNode("", true),
                                                        (!documentsPanel.data.invoice_url&&!documentsPanel.data.bank_slip_url&&!documentsPanel.data.pix_copy_paste&&!documentsPanel.data.identification_field&&!documentsPanel.data.bar_code)
                                                          ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Nenhum documento disponível para esta cobrança no momento."))
                                                          : _createCommentVNode("", true),
                                                        (documentsPanel.notice)
                                                          ? (_openBlock(), _createElementBlock("p", {
                                                              key: 3,
                                                              role: "status"
                                                            }, _toDisplayString(documentsPanel.notice), 1))
                                                          : _createCommentVNode("", true)
                                                      ], 64))
                                                    : _createCommentVNode("", true)], 8, ["id", "aria-label"]))
                                            : _createCommentVNode("", true),
                                          (charge.payment_source!=='crm')
                                            ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [(charge.collection_mode==='provider' && charge.billing_type==='PIX')
                                                ? (_openBlock(), _createElementBlock("div", {
                                                    key: 0,
                                                    class: "x-form"
                                                  }, [_createElementVNode("button", {
                                                    type: "button",
                                                    class: "btn btn-secondary",
                                                    "aria-expanded": autoPix.state.id===charge.id,
                                                    onClick: $event => (autoPix.open(charge.id))
                                                  }, "Pix Automático", 8, ["aria-expanded", "onClick"]), (autoPix.state.id===charge.id)
                                                    ? (_openBlock(), _createElementBlock("div", {
                                                        key: 0,
                                                        class: "x-form",
                                                        "aria-live": "polite"
                                                      }, [(autoPix.state.busy)
                                                        ? (_openBlock(), _createElementBlock("p", {
                                                            key: 0,
                                                            role: "status"
                                                          }, "Consultando a cobrança…"))
                                                        : _createCommentVNode("", true), (autoPix.state.error)
                                                        ? (_openBlock(), _createElementBlock("div", {
                                                            key: 1,
                                                            role: "alert"
                                                          }, [_createElementVNode("p", null, _toDisplayString(autoPix.state.error), 1), _createElementVNode("button", {
                                                            type: "button",
                                                            class: "btn btn-secondary",
                                                            disabled: autoPix.state.busy,
                                                            onClick: autoPix.reload
                                                          }, "Consultar novamente", 8, ["disabled", "onClick"])]))
                                                        : _createCommentVNode("", true), (autoPix.state.view)
                                                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [(autoPix.state.view.can_enroll)
                                                            ? (_openBlock(), _createElementBlock("form", {
                                                                key: 0,
                                                                onSubmit: _withModifiers(autoPix.enroll, ["prevent"])
                                                              }, [
                                                                _createElementVNode("p", null, [_createTextVNode("Primeiro pagamento de "), _createElementVNode("strong", null, _toDisplayString(autoPix.money(autoPix.state.view.amount)), 1)]),
                                                                _createElementVNode("label", null, [_createTextVNode("Frequência dos próximos débitos"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((autoPix.state.frequency) = $event) }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(autoPix.frequencies, (label, code) => {
                                                                  return (_openBlock(), _createElementBlock("option", {
                                                                    key: code,
                                                                    value: code
                                                                  }, _toDisplayString(label), 9, ["value"]))
                                                                }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, autoPix.state.frequency]])]),
                                                                _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                                                  type: "checkbox",
                                                                  "onUpdate:modelValue": $event => ((autoPix.state.accepted) = $event)
                                                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, autoPix.state.accepted]]), _createTextVNode(" " + _toDisplayString(autoPix.state.view.terms), 1)]),
                                                                _createElementVNode("button", {
                                                                  type: "submit",
                                                                  class: "btn btn-primary",
                                                                  disabled: !autoPix.state.accepted || autoPix.state.busy
                                                                }, "Gerar QR de adesão", 8, ["disabled"])
                                                              ], 40, ["onSubmit"]))
                                                            : _createCommentVNode("", true), (autoPix.state.view.authorization)
                                                            ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
                                                                _createElementVNode("p", null, [_createTextVNode("Autorização "), _createElementVNode("strong", null, _toDisplayString(autoPix.label(autoPix.state.view.authorization.status)), 1), _createTextVNode(" · " + _toDisplayString(autoPix.frequencies[autoPix.state.view.authorization.frequency]), 1)]),
                                                                (autoPix.state.view.authorization.payload)
                                                                  ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [(autoPix.state.view.authorization.encoded_image)
                                                                      ? (_openBlock(), _createElementBlock("img", {
                                                                          key: 0,
                                                                          src: 'data:image/png;base64,'+autoPix.state.view.authorization.encoded_image,
                                                                          width: "160",
                                                                          height: "160",
                                                                          alt: "QR Pix da adesão"
                                                                        }, null, 8, ["src"]))
                                                                      : _createCommentVNode("", true), _createElementVNode("label", null, [_createTextVNode("Pix copia e cola"), _createElementVNode("textarea", {
                                                                      readonly: "",
                                                                      value: autoPix.state.view.authorization.payload,
                                                                      onFocus: $event => ($event.target.select())
                                                                    }, null, 40, ["value", "onFocus"])]), (autoPix.state.view.authorization.expires_at)
                                                                      ? (_openBlock(), _createElementBlock("p", { key: 1 }, "QR válido até " + _toDisplayString(new Date(autoPix.state.view.authorization.expires_at).toLocaleString('pt-BR')) + ".", 1))
                                                                      : _createCommentVNode("", true)], 64))
                                                                  : _createCommentVNode("", true),
                                                                (autoPix.state.view.authorization.cycles.length)
                                                                  ? (_openBlock(), _createElementBlock("ul", { key: 1 }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(autoPix.state.view.authorization.cycles, (c) => {
                                                                      return (_openBlock(), _createElementBlock("li", { key: c.id }, [_createTextVNode(_toDisplayString(c.due_on.split('-').reverse().join('/')) + " · " + _toDisplayString(autoPix.money(c.amount)) + " · " + _toDisplayString(autoPix.label(c.status)), 1), (c.instruction_status)
                                                                        ? (_openBlock(), _createElementBlock("span", { key: 0 }, " · " + _toDisplayString(autoPix.label(c.instruction_status)), 1))
                                                                        : _createCommentVNode("", true)]))
                                                                    }), 128))]))
                                                                  : _createCommentVNode("", true),
                                                                _createElementVNode("button", {
                                                                  type: "button",
                                                                  class: "btn btn-secondary",
                                                                  disabled: autoPix.state.busy,
                                                                  onClick: autoPix.refresh
                                                                }, "Atualizar situação", 8, ["disabled", "onClick"]),
                                                                (['CREATED','ACTIVE'].includes(autoPix.state.view.authorization.status))
                                                                  ? (_openBlock(), _createElementBlock("button", {
                                                                      key: 2,
                                                                      type: "button",
                                                                      class: "btn btn-secondary",
                                                                      disabled: autoPix.state.busy || autoPix.state.confirmCancel,
                                                                      onClick: autoPix.cancel
                                                                    }, "Cancelar autorização", 8, ["disabled", "onClick"]))
                                                                  : _createCommentVNode("", true)
                                                              ], 64))
                                                            : (!autoPix.state.view.can_enroll)
                                                              ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Adesão indisponível para esta cobrança."))
                                                              : _createCommentVNode("", true)], 64))
                                                        : _createCommentVNode("", true)]))
                                                    : _createCommentVNode("", true)]))
                                                : _createCommentVNode("", true), (charge.has_card_checkout)
                                                ? (_openBlock(), _createElementBlock("div", {
                                                    key: 1,
                                                    class: "family-attention"
                                                  }, [_createElementVNode("button", {
                                                    type: "button",
                                                    class: "link-button",
                                                    onClick: $event => (cards.load(charge.id))
                                                  }, "Consultar cartão desta cobrança", 8, ["onClick"]), (cards.state.charge===charge.id)
                                                    ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [(cards.state.loading)
                                                        ? (_openBlock(), _createElementBlock("p", {
                                                            key: 0,
                                                            role: "status"
                                                          }, "Consultando cartão…"))
                                                        : _createCommentVNode("", true), (cards.state.error)
                                                        ? (_openBlock(), _createElementBlock("p", {
                                                            key: 1,
                                                            role: "alert"
                                                          }, _toDisplayString(cards.state.error), 1))
                                                        : _createCommentVNode("", true), (cards.state.view?.checkout)
                                                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [
                                                            _createElementVNode("p", null, "Valor no cartão " + _toDisplayString(money(String(cards.state.view.checkout.quote.charged_cents/100))), 1),
                                                            (cards.state.view.checkout.mode==='recurrent')
                                                              ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Assinatura hospedada no Asaas com início em " + _toDisplayString(date(cards.state.view.checkout.first_due)) + " e término em " + _toDisplayString(date(cards.state.view.checkout.ends_on)) + ".", 1))
                                                              : _createCommentVNode("", true),
                                                            (cards.link(cards.state.view.checkout.checkout_url))
                                                              ? (_openBlock(), _createElementBlock("a", {
                                                                  key: 1,
                                                                  href: cards.link(cards.state.view.checkout.checkout_url),
                                                                  target: "_blank",
                                                                  rel: "noopener noreferrer"
                                                                }, "Abrir checkout seguro do Asaas", 8, ["href"]))
                                                              : _createCommentVNode("", true),
                                                            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(cards.state.view.checkout.payments, (payment) => {
                                                              return (_openBlock(), _createElementBlock("div", { key: payment.id }, [(payment.status==='RECEIVED')
                                                                ? (_openBlock(), _createElementBlock("button", {
                                                                    key: 0,
                                                                    type: "button",
                                                                    class: "link-button",
                                                                    onClick: $event => (run(()=>download('/family/students/'+s.studentId+'/charges/'+charge.id+'/cards/receipts/'+payment.id+'.pdf','comprovante-cartao.pdf')))
                                                                  }, "Comprovante de " + _toDisplayString(money(String(payment.value))), 9, ["onClick"]))
                                                                : _createCommentVNode("", true)]))
                                                            }), 128)),
                                                            (cards.state.view.can_authorize)
                                                              ? (_openBlock(), _createElementBlock("form", {
                                                                  key: 2,
                                                                  onSubmit: _withModifiers($event => (cards.submit(false)), ["prevent"])
                                                                }, [
                                                                  _createElementVNode("h3", null, "Autorizar cartão para próximas mensalidades"),
                                                                  _createElementVNode("label", null, [_createTextVNode("Limite por título (R$)"), _withDirectives(_createElementVNode("input", {
                                                                    "onUpdate:modelValue": $event => ((cards.state.limit) = $event),
                                                                    type: "number",
                                                                    min: "0.01",
                                                                    step: "0.01",
                                                                    required: ""
                                                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, cards.state.limit]])]),
                                                                  _createElementVNode("label", null, [_createTextVNode("Autorização válida até"), _withDirectives(_createElementVNode("input", {
                                                                    "onUpdate:modelValue": $event => ((cards.state.until) = $event),
                                                                    type: "date",
                                                                    required: ""
                                                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, cards.state.until]])]),
                                                                  _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                                                    type: "checkbox",
                                                                    "onUpdate:modelValue": $event => ((cards.state.agreed) = $event),
                                                                    required: ""
                                                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, cards.state.agreed]]), _createTextVNode(_toDisplayString(cards.state.view.terms), 1)]),
                                                                  _createElementVNode("button", {
                                                                    class: "btn",
                                                                    disabled: cards.state.loading||!cards.state.agreed
                                                                  }, "Autorizar débitos por título", 8, ["disabled"])
                                                                ], 40, ["onSubmit"]))
                                                              : _createCommentVNode("", true),
                                                            (cards.state.view.authorization?.active)
                                                              ? (_openBlock(), _createElementBlock("div", { key: 3 }, [_createElementVNode("p", null, "Débitos autorizados até " + _toDisplayString(date(cards.state.view.authorization.ends_on)) + ", com limite por título de " + _toDisplayString(money(String(cards.state.view.authorization.limit_cents/100))) + ".", 1), _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                                                                  type: "checkbox",
                                                                  "onUpdate:modelValue": $event => ((cards.state.revoke) = $event)
                                                                }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, cards.state.revoke]]), _createTextVNode("Quero revogar os débitos futuros")]), _createElementVNode("button", {
                                                                  class: "btn",
                                                                  onClick: $event => (cards.submit(true)),
                                                                  disabled: cards.state.loading||!cards.state.revoke
                                                                }, "Revogar autorização", 8, ["onClick", "disabled"])]))
                                                              : _createCommentVNode("", true)
                                                          ], 64))
                                                        : _createCommentVNode("", true)], 64))
                                                    : _createCommentVNode("", true)]))
                                                : _createCommentVNode("", true)], 64))
                                            : _createCommentVNode("", true)
                                        ]))
                                      }), 128)),
                                      (s.financeLoaded&&!s.charges.length)
                                        ? (_openBlock(), _createElementBlock("p", {
                                            key: 4,
                                            class: "family-empty"
                                          }, "Nenhuma cobrança registrada para estas matrículas."))
                                        : _createCommentVNode("", true),
                                      (s.financeLoaded&&s.financeTotal>s.financePageSize)
                                        ? (_openBlock(), _createElementBlock("nav", {
                                            key: 5,
                                            "aria-label": "Páginas de cobranças"
                                          }, [
                                            _createElementVNode("button", {
                                              class: "link-button",
                                              disabled: s.busy||s.financePage===1,
                                              onClick: $event => (run(()=>finance(s.financePage-1)))
                                            }, "Anterior", 8, ["disabled", "onClick"]),
                                            _createTextVNode(),
                                            _createElementVNode("span", null, "Página " + _toDisplayString(s.financePage) + " de " + _toDisplayString(Math.ceil(s.financeTotal/s.financePageSize)), 1),
                                            _createTextVNode(),
                                            _createElementVNode("button", {
                                              class: "link-button",
                                              disabled: s.busy||s.financePage*s.financePageSize>=s.financeTotal,
                                              onClick: $event => (run(()=>finance(s.financePage+1)))
                                            }, "Próxima", 8, ["disabled", "onClick"])
                                          ]))
                                        : _createCommentVNode("", true)
                                    ], 64))], 512)), [[_vShow, s.section==='finance']])
                              : _createCommentVNode("", true)
                          ], 64))
                        : _createCommentVNode("", true),
                      (['news','agenda'].includes(s.section))
                        ? (_openBlock(), _createElementBlock("section", {
                            key: 5,
                            class: "panel family-detail-panel"
                          }, [
                            _createElementVNode("h2", null, _toDisplayString(s.section==='agenda'?'Agenda da escola':'Comunicados da escola'), 1),
                            _createElementVNode("p", { class: "muted" }, "Publicações disponíveis para o seu perfil nesta instituição."),
                            _createElementVNode("form", {
                              class: "family-feed-search",
                              onSubmit: _withModifiers(searchFeed, ["prevent"])
                            }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Buscar " + _toDisplayString(s.section==='agenda'?'compromisso':'comunicado'), 1), _withDirectives(_createElementVNode("input", {
                              type: "search",
                              maxlength: "160",
                              "onUpdate:modelValue": $event => ((s.feedQuery) = $event)
                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, s.feedQuery]])]), _createElementVNode("button", {
                              type: "submit",
                              class: "btn btn-secondary",
                              disabled: s.feedBusy
                            }, "Buscar", 8, ["disabled"])], 40, ["onSubmit"]),
                            (s.feedBusy)
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 0,
                                  role: "status"
                                }, "Carregando publicações…"))
                              : _createCommentVNode("", true),
                            (s.feedError)
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 1,
                                  class: "alert error",
                                  role: "alert"
                                }, [_createTextVNode(_toDisplayString(s.feedError) + " ", 1), _createElementVNode("button", {
                                  class: "link-button",
                                  onClick: $event => (loadFeed(s.feedPage))
                                }, "Tentar novamente", 8, ["onClick"])]))
                              : _createCommentVNode("", true),
                            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.feedItems, (post) => {
                              return (_openBlock(), _createElementBlock("article", {
                                key: post.id,
                                class: "family-post"
                              }, [(_openBlock(), _createElementBlock("svg", {
                                class: "ui-icon",
                                "aria-hidden": "true"
                              }, [_createElementVNode("use", { href: '/ui-icons.svg#'+(post.kind==='event'?'clock':'bell') }, null, 8, ["href"])])), _createElementVNode("div", null, [
                                _createElementVNode("button", {
                                  class: "family-post-title",
                                  onClick: $event => (openPost(post))
                                }, _toDisplayString(post.title), 9, ["onClick"]),
                                _createElementVNode("p", null, _toDisplayString(post.summary), 1),
                                _createElementVNode("small", null, _toDisplayString(date(post.kind==='event'?post.event_start:post.publish_at)) + _toDisplayString(post.location?' · '+post.location:''), 1),
                                _createElementVNode("button", {
                                  class: "link-button family-read",
                                  onClick: $event => (openPost(post))
                                }, "Ler publicação →", 8, ["onClick"])
                              ])]))
                            }), 128)),
                            (!s.feedBusy&&!s.feedError&&!s.feedItems.length)
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 2,
                                  class: "family-empty"
                                }, _toDisplayString(s.feedTerm?'Nenhuma publicação corresponde à busca.':'Nenhuma publicação disponível.'), 1))
                              : _createCommentVNode("", true),
                            (s.feedTotal>12)
                              ? (_openBlock(), _createElementBlock("div", {
                                  key: 3,
                                  class: "family-pagination"
                                }, [_createElementVNode("button", {
                                  class: "btn btn-secondary",
                                  disabled: s.feedBusy||s.feedPage<=1,
                                  onClick: $event => (loadFeed(s.feedPage-1))
                                }, "Anterior", 8, ["disabled", "onClick"]), _createElementVNode("span", null, "Página " + _toDisplayString(s.feedPage), 1), _createElementVNode("button", {
                                  class: "btn btn-secondary",
                                  disabled: s.feedBusy||s.feedPage*12>=s.feedTotal,
                                  onClick: $event => (loadFeed(s.feedPage+1))
                                }, "Próxima", 8, ["disabled", "onClick"])]))
                              : _createCommentVNode("", true)
                          ]))
                        : _createCommentVNode("", true),
                      (isOpen('support'))
                        ? _withDirectives((_openBlock(), _createElementBlock("div", {
                            key: 6,
                            id: "family-protocols"
                          }, [(_openBlock(), _createBlock(_component_portal_protocols, {
                            key: [s.account.id,s.schoolId,s.studentId,student()?.academic_authorized,student()?.financial_authorized].join(':'),
                            area: "family",
                            "school-id": s.schoolId,
                            "student-id": s.studentId,
                            academic: student()?.academic_authorized!==false,
                            financial: student()?.financial_authorized===true,
                            request: mail.request,
                            download: download
                          }, null, 8, ["school-id", "student-id", "academic", "financial", "request", "download"]))], 512)), [[_vShow, s.section==='support']])
                        : _createCommentVNode("", true),
                      (s.selectedPost)
                        ? (_openBlock(), _createElementBlock("section", {
                            key: 7,
                            id: "family-post-detail",
                            tabindex: "-1",
                            class: "panel family-detail-panel family-post-detail",
                            "aria-label": "Publicação selecionada"
                          }, [
                            _createElementVNode("div", { class: "panel-header" }, [_createElementVNode("h2", null, _toDisplayString(s.selectedPost.title), 1), _createElementVNode("button", {
                              class: "btn btn-secondary",
                              onClick: closePost
                            }, "Fechar leitura", 8, ["onClick"])]),
                            _createElementVNode("p", { class: "muted" }, _toDisplayString(date(s.selectedPost.kind==='event'?s.selectedPost.event_start:s.selectedPost.publish_at)), 1),
                            (s.selectedPost.location)
                              ? (_openBlock(), _createElementBlock("p", { key: 0 }, _toDisplayString(s.selectedPost.location), 1))
                              : _createCommentVNode("", true),
                            (s.selectedPost.event_end)
                              ? (_openBlock(), _createElementBlock("p", { key: 1 }, "Até " + _toDisplayString(date(s.selectedPost.event_end)), 1))
                              : _createCommentVNode("", true),
                            (s.selectedPost.summary)
                              ? (_openBlock(), _createElementBlock("p", { key: 2 }, [_createElementVNode("strong", null, _toDisplayString(s.selectedPost.summary), 1)]))
                              : _createCommentVNode("", true),
                            _createElementVNode("p", { class: "family-post-content" }, _toDisplayString(s.selectedPost.content), 1)
                          ]))
                        : _createCommentVNode("", true)
                    ], 64))
              ], 8, ["aria-labelledby"])]),
              _createElementVNode("footer", { class: "family-footer" }, [
                _createTextVNode(_toDisplayString(identity.display_name) + " · " + _toDisplayString(portalName()) + " ", 1),
                _createElementVNode("span", null, "Atendimento pela secretaria"),
                _createElementVNode("button", {
                  type: "button",
                  class: "system-about-trigger",
                  "aria-haspopup": "dialog",
                  onClick: $event => ($event.currentTarget.nextElementSibling.showModal())
                }, [(_openBlock(), _createElementBlock("svg", {
                  "aria-hidden": "true",
                  width: "15",
                  height: "15",
                  viewBox: "0 0 20 20",
                  fill: "none",
                  stroke: "currentColor",
                  "stroke-width": "1.5"
                }, [_createElementVNode("circle", {
                  cx: "10",
                  cy: "10",
                  r: "8"
                }), _createElementVNode("path", { d: "M10 9v5m0-9v2" })])), _createTextVNode(" Sobre o sistema ")], 8, ["onClick"]),
                _createElementVNode("dialog", {
                  class: "system-about",
                  "aria-labelledby": "system-about-title",
                  onClick: _withModifiers($event => ($event.currentTarget.close()), ["self"])
                }, [_createElementVNode("div", { class: "system-about-body" }, [_createElementVNode("header", null, [_createElementVNode("h2", { id: "system-about-title" }, "Sobre o sistema"), _createElementVNode("button", {
                  type: "button",
                  "aria-label": "Fechar",
                  autofocus: "",
                  onClick: $event => ($event.currentTarget.closest('dialog').close())
                }, [(_openBlock(), _createElementBlock("svg", {
                  "aria-hidden": "true",
                  width: "18",
                  height: "18",
                  viewBox: "0 0 18 18",
                  fill: "none",
                  stroke: "currentColor",
                  "stroke-width": "1.6"
                }, [_createElementVNode("path", { d: "m4 4 10 10M14 4 4 14" })]))], 8, ["onClick"])]), _createElementVNode("div", { class: "system-about-product" }, [_createElementVNode("div", null, [_createElementVNode("strong", null, "PIGE360 Self"), _createElementVNode("p", null, _toDisplayString(identity.display_name), 1)]), _createElementVNode("small", null, "Versão 0.12.1")]), _createElementVNode("section", { "aria-label": "Análise e desenvolvimento" }, [_createElementVNode("div", { class: "system-about-author" }, [_createElementVNode("div", null, [_createElementVNode("p", null, "Análise e desenvolvimento"), _createElementVNode("strong", null, "Wallace Kleiton")]), _createElementVNode("img", {
                  src: "/api/v1/public/website/credits/wwsoftwares.webp",
                  loading: "lazy",
                  alt: "WWSoftware's Sistemas e Tecnologias",
                  width: "164",
                  height: "34"
                })]), _createElementVNode("div", { class: "system-about-contact" }, [
                  _createElementVNode("p", null, "E-mail"),
                  _createElementVNode("a", { href: "mailto:wallace.almeida@wwsoftwares.com.br" }, "wallace.almeida@wwsoftwares.com.br"),
                  _createElementVNode("p", null, "Telefones"),
                  _createElementVNode("div", { class: "system-about-phone" }, [_createElementVNode("a", { href: "tel:+5575988449231" }, "+55 (75) 98844-9231"), _createElementVNode("a", {
                    href: "https://wa.me/5575988449231",
                    target: "_blank",
                    rel: "noopener noreferrer",
                    "aria-label": "WhatsApp +55 (75) 98844-9231"
                  }, "WhatsApp")]),
                  _createElementVNode("div", { class: "system-about-phone" }, [_createElementVNode("a", { href: "tel:+5575983334153" }, "+55 (75) 98333-4153"), _createElementVNode("a", {
                    href: "https://wa.me/5575983334153",
                    target: "_blank",
                    rel: "noopener noreferrer",
                    "aria-label": "WhatsApp +55 (75) 98333-4153"
                  }, "WhatsApp")])
                ])])])], 8, ["onClick"])
              ])
            ], 8, ["inert"])
          ], 2))], 40, ["aria-busy", "onKeydown"]))
  }
},learning:function render(_ctx, _cache) {
  with (_ctx) {
    const { renderList: _renderList, Fragment: _Fragment, openBlock: _openBlock, createElementBlock: _createElementBlock, toDisplayString: _toDisplayString, vModelSelect: _vModelSelect, createElementVNode: _createElementVNode, withDirectives: _withDirectives, createTextVNode: _createTextVNode, createCommentVNode: _createCommentVNode, normalizeClass: _normalizeClass, normalizeStyle: _normalizeStyle } = _Vue

    return (_openBlock(), _createElementBlock("section", {
      class: "learning-workspace",
      "aria-label": "Boletim e frequência",
      "aria-busy": state.busy
    }, [
      _createElementVNode("div", { class: "bulletin-controls" }, [
        (!props.studentId && state.students.length>1)
          ? (_openBlock(), _createElementBlock("label", {
              key: 0,
              class: "field"
            }, [_createTextVNode("Aluno "), _withDirectives(_createElementVNode("select", {
              "onUpdate:modelValue": $event => ((state.studentId) = $event),
              onChange: selectStudent,
              disabled: state.busy
            }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.students, (item) => {
              return (_openBlock(), _createElementBlock("option", {
                key: item.student_id,
                value: item.student_id
              }, _toDisplayString(item.student_name), 9, ["value"]))
            }), 128))], 40, ["onUpdate:modelValue", "onChange", "disabled"]), [[_vModelSelect, state.studentId]])]))
          : _createCommentVNode("", true),
        (student()?.enrollments.length>1)
          ? (_openBlock(), _createElementBlock("label", {
              key: 1,
              class: "field"
            }, [_createTextVNode("Matrícula "), _withDirectives(_createElementVNode("select", {
              "onUpdate:modelValue": $event => ((state.enrollmentId) = $event),
              onChange: $event => (state.groupId=''),
              disabled: state.busy
            }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(student().enrollments, (item) => {
              return (_openBlock(), _createElementBlock("option", {
                key: item.enrollment_id,
                value: item.enrollment_id
              }, _toDisplayString(item.year_name) + " · " + _toDisplayString(item.class_name) + " · " + _toDisplayString(item.number), 9, ["value"]))
            }), 128))], 40, ["onUpdate:modelValue", "onChange", "disabled"]), [[_vModelSelect, state.enrollmentId]])]))
          : _createCommentVNode("", true),
        (periodGroups.length>1)
          ? (_openBlock(), _createElementBlock("label", {
              key: 2,
              class: "field"
            }, [_createTextVNode("Período e turma "), _withDirectives(_createElementVNode("select", {
              "onUpdate:modelValue": $event => ((state.groupId) = $event),
              disabled: state.busy
            }, [_createElementVNode("option", { value: "" }, "Todos os períodos"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodGroups, (group) => {
              return (_openBlock(), _createElementBlock("option", {
                key: group.id,
                value: group.id
              }, _toDisplayString(group.label) + " · " + _toDisplayString(group.className), 9, ["value"]))
            }), 128))], 8, ["onUpdate:modelValue", "disabled"]), [[_vModelSelect, state.groupId]])]))
          : _createCommentVNode("", true),
        _createElementVNode("button", {
          type: "button",
          class: "btn btn-secondary",
          disabled: state.busy,
          onClick: load
        }, "Atualizar boletim", 8, ["disabled", "onClick"])
      ]),
      (state.error)
        ? (_openBlock(), _createElementBlock("div", {
            key: 0,
            class: "alert error",
            role: "alert"
          }, _toDisplayString(state.error), 1))
        : _createCommentVNode("", true),
      (state.busy)
        ? (_openBlock(), _createElementBlock("p", {
            key: 1,
            class: "muted",
            role: "status"
          }, "Carregando informações escolares…"))
        : _createCommentVNode("", true),
      (student() && !student().enrollments.length)
        ? (_openBlock(), _createElementBlock("p", {
            key: 2,
            class: "empty-state"
          }, [_createElementVNode("strong", { class: "learning-student-name" }, _toDisplayString(student().student_name), 1), _createTextVNode(" ainda não tem uma matrícula disponível para consulta.")]))
        : _createCommentVNode("", true),
      (!state.students.length && !state.busy && !state.error)
        ? (_openBlock(), _createElementBlock("div", {
            key: 3,
            class: "empty-state"
          }, [_createElementVNode("h3", null, "Nenhum aluno vinculado"), _createElementVNode("p", null, "Solicite à Secretaria a conferência do seu vínculo com o cadastro escolar.")]))
        : _createCommentVNode("", true),
      (enrollment())
        ? (_openBlock(), _createElementBlock("article", {
            key: 4,
            class: _normalizeClass(["bulletin-sheet", 'bulletin-'+model]),
            style: _normalizeStyle({'--bulletin-color':enrollment().report_color||'var(--primary)','font-family':fonts[student()?.report_font]||'inherit','--bulletin-title-font':fonts[student()?.report_font]||'Georgia, serif'})
          }, [_createElementVNode("header", { class: "bulletin-heading" }, [_createElementVNode("div", { class: "bulletin-school" }, [(student()?.report_logo || props.identity?.logo_url)
            ? (_openBlock(), _createElementBlock("img", {
                key: 0,
                src: student()?.report_logo || props.identity.logo_url,
                alt: ""
              }, null, 8, ["src"]))
            : _createCommentVNode("", true), _createElementVNode("div", null, [_createElementVNode("p", null, _toDisplayString(student()?.school_name), 1), _createElementVNode("h2", null, "Boletim escolar")])]), _createElementVNode("div", { class: "bulletin-edition" }, [_createElementVNode("strong", null, _toDisplayString(modelNames[model]), 1), (enrollment().year_name)
            ? (_openBlock(), _createElementBlock("span", { key: 0 }, _toDisplayString(enrollment().year_name), 1))
            : _createCommentVNode("", true)])]), _createElementVNode("div", { class: "bulletin-body" }, [_createElementVNode("section", {
            class: "bulletin-profile",
            "aria-label": "Identificação do estudante"
          }, [_createElementVNode("div", { class: "bulletin-person" }, [(student()?.photo)
            ? (_openBlock(), _createElementBlock("img", {
                key: 0,
                src: student().photo,
                alt: "Foto do estudante",
                class: "bulletin-photo"
              }, null, 8, ["src"]))
            : (_openBlock(), _createElementBlock("span", {
                key: 1,
                class: "bulletin-photo bulletin-photo-empty",
                role: "img",
                "aria-label": "Foto não cadastrada"
              }, [(_openBlock(), _createElementBlock("svg", {
                class: "ui-icon",
                "aria-hidden": "true"
              }, [_createElementVNode("use", { href: "/ui-icons.svg#students" })]))])), _createElementVNode("div", null, [_createElementVNode("p", { class: "bulletin-label" }, "Estudante"), _createElementVNode("h3", { class: "learning-student-name" }, _toDisplayString(student().student_name), 1), (enrollment().grade_name || enrollment().class_name)
            ? (_openBlock(), _createElementBlock("p", {
                key: 0,
                class: "bulletin-class"
              }, _toDisplayString([enrollment().grade_name,enrollment().class_name].filter(Boolean).join(' · ')), 1))
            : _createCommentVNode("", true)])]), _createElementVNode("dl", { class: "bulletin-facts" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(facts, ([label,value]) => {
            return (_openBlock(), _createElementBlock("div", { key: label }, [_createElementVNode("dt", null, _toDisplayString(label), 1), _createElementVNode("dd", null, _toDisplayString(value), 1)]))
          }), 128))]), uniformStatus
            ? (_openBlock(), _createElementBlock("p", {
                key: 0,
                class: "bulletin-status"
              }, [_createElementVNode("span", { class: "bulletin-label" }, "Situação dos resultados"), _createElementVNode("strong", null, _toDisplayString(uniformStatus), 1)]))
            : _createCommentVNode("", true)]), _createElementVNode("div", { class: "bulletin-results" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(tables, (matrix) => {
            return (_openBlock(), _createElementBlock("section", {
              key: matrix.key,
              class: "bulletin-matrix"
            }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(tableKinds, (kind) => {
              return (_openBlock(), _createElementBlock("section", {
                key: kind,
                class: "bulletin-table-section"
              }, [_createElementVNode("div", { class: "bulletin-table-heading" }, [_createElementVNode("h3", null, _toDisplayString(titles[kind]), 1), (matrix.className)
                ? (_openBlock(), _createElementBlock("p", { key: 0 }, _toDisplayString(matrix.className), 1))
                : _createCommentVNode("", true)]), _createElementVNode("table", { class: "bulletin-table" }, [_createElementVNode("caption", { class: "sr-only" }, _toDisplayString(titles[kind]) + " · " + _toDisplayString(matrix.className) + " · " + _toDisplayString(matrix.periodLabel), 1), _createElementVNode("thead", null, [_createElementVNode("tr", null, [_createElementVNode("th", {
                scope: "col",
                rowspan: kind==='integrated'?2:1
              }, "Componente curricular", 8, ["rowspan"]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(matrix.periods, (period) => {
                return (_openBlock(), _createElementBlock("th", {
                  scope: kind==='integrated'?'colgroup':'col',
                  colspan: kind==='integrated'?2:1,
                  key: period.period_id
                }, _toDisplayString(period.period_name), 9, ["scope", "colspan"]))
              }), 128))]), (kind==='integrated')
                ? (_openBlock(), _createElementBlock("tr", {
                    key: 0,
                    class: "bulletin-subhead"
                  }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(matrix.periods, (period) => {
                    return (_openBlock(), _createElementBlock(_Fragment, { key: period.period_id }, [_createElementVNode("th", { scope: "col" }, "Nota / conceito"), _createElementVNode("th", { scope: "col" }, "Frequência")], 64))
                  }), 128))]))
                : _createCommentVNode("", true)]), _createElementVNode("tbody", null, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(matrix.rows, (row) => {
                return (_openBlock(), _createElementBlock("tr", { key: row.id }, [_createElementVNode("th", { scope: "row" }, _toDisplayString(row.name), 1), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(row.cells, (cell) => {
                  return (_openBlock(), _createElementBlock(_Fragment, { key: cell.period.period_id }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(kind==='integrated' && cell.result?['grade','attendance']:[kind], (part) => {
                    return (_openBlock(), _createElementBlock("td", {
                      key: part,
                      class: _normalizeClass('bulletin-part-'+part),
                      colspan: kind==='integrated' && !cell.result?2:1
                    }, [(part!=='attendance' || kind==='attendance')
                      ? (_openBlock(), _createElementBlock("span", {
                          key: 0,
                          class: "bulletin-mobile-period",
                          "aria-hidden": "true"
                        }, _toDisplayString(cell.period.period_name), 1))
                      : _createCommentVNode("", true), (cell.result)
                      ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [_createElementVNode("dl", { class: "bulletin-values" }, [(part!=='attendance')
                          ? (_openBlock(), _createElementBlock("div", {
                              key: 0,
                              class: "bulletin-grade"
                            }, [_createElementVNode("dt", null, "Nota / conceito"), _createElementVNode("dd", { "data-metric": "grade" }, _toDisplayString(cell.result.grade_display ?? 'Não informado'), 1)]))
                          : _createCommentVNode("", true), (part!=='grade')
                          ? (_openBlock(), _createElementBlock("div", {
                              key: 1,
                              class: "bulletin-frequency"
                            }, [_createElementVNode("dt", null, "Frequência"), _createElementVNode("dd", { "data-metric": "frequency" }, _toDisplayString(percent(cell.result.attendance.percentage)), 1)]))
                          : _createCommentVNode("", true), (part!=='attendance' && cell.result.recovery?.length)
                          ? (_openBlock(), _createElementBlock("div", {
                              key: 2,
                              class: "bulletin-recovery"
                            }, [_createElementVNode("dt", null, "Recuperação"), _createElementVNode("dd", null, _toDisplayString(cell.result.recovery.join(', ')), 1)]))
                          : _createCommentVNode("", true)]), (part!=='grade')
                          ? (_openBlock(), _createElementBlock("p", {
                              key: 0,
                              class: "bulletin-counts"
                            }, [
                              _createElementVNode("span", null, _toDisplayString(cell.result.attendance.total) + " " + _toDisplayString(cell.result.attendance.total===1?'aula':'aulas'), 1),
                              _createElementVNode("span", null, _toDisplayString(cell.result.attendance.absent) + " " + _toDisplayString(cell.result.attendance.absent===1?'falta':'faltas'), 1),
                              (cell.result.attendance.justified_absence)
                                ? (_openBlock(), _createElementBlock("span", { key: 0 }, _toDisplayString(cell.result.attendance.justified_absence) + " " + _toDisplayString(cell.result.attendance.justified_absence===1?'falta justificada':'faltas justificadas'), 1))
                                : _createCommentVNode("", true),
                              (cell.result.attendance.unrecorded)
                                ? (_openBlock(), _createElementBlock("span", { key: 1 }, _toDisplayString(cell.result.attendance.unrecorded) + " " + _toDisplayString(cell.result.attendance.unrecorded===1?'aula':'aulas') + " sem chamada", 1))
                                : _createCommentVNode("", true)
                            ]))
                          : _createCommentVNode("", true), (part!=='attendance' && !uniformStatus && cell.result.result_label)
                          ? (_openBlock(), _createElementBlock("p", {
                              key: 1,
                              class: "bulletin-cell-status"
                            }, _toDisplayString(cell.result.result_label), 1))
                          : _createCommentVNode("", true)], 64))
                      : (_openBlock(), _createElementBlock("span", {
                          key: 2,
                          class: "bulletin-pending"
                        }, _toDisplayString(cell.empty), 1))], 10, ["colspan"]))
                  }), 128))], 64))
                }), 128))]))
              }), 128))])])]))
            }), 128))]))
          }), 128)), (opinions.length)
            ? (_openBlock(), _createElementBlock("section", {
                key: 0,
                class: "bulletin-opinions"
              }, [_createElementVNode("h3", null, "Pareceres pedagógicos"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(opinions, (item) => {
                return (_openBlock(), _createElementBlock("div", { key: JSON.stringify([item.diary_id,item.period_id]) }, [_createElementVNode("h4", null, [_createTextVNode(_toDisplayString(item.component_name) + " · " + _toDisplayString(item.period_name) + " ", 1), (item.class_label)
                  ? (_openBlock(), _createElementBlock("span", { key: 0 }, "· " + _toDisplayString(item.class_label), 1))
                  : _createCommentVNode("", true)]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(item.opinions, (opinion, index) => {
                  return (_openBlock(), _createElementBlock("p", { key: index }, _toDisplayString(opinion), 1))
                }), 128))]))
              }), 128))]))
            : _createCommentVNode("", true), (!periodGroups.length)
            ? (_openBlock(), _createElementBlock("div", {
                key: 1,
                class: "empty-state"
              }, [_createElementVNode("h3", null, "Resultados ainda não publicados"), _createElementVNode("p", null, "As notas e a frequência aparecerão após a conferência e publicação pela escola.")]))
            : _createCommentVNode("", true)])]), _createElementVNode("footer", { class: "bulletin-footer" }, [(periodGroups.length)
            ? (_openBlock(), _createElementBlock("div", {
                key: 0,
                class: "bulletin-downloads"
              }, [_createElementVNode("div", null, [_createElementVNode("h3", null, "Boletim em PDF"), _createElementVNode("p", null, "A via de consulta reúne os resultados publicados da matrícula.")]), _createElementVNode("button", {
                class: "btn btn-primary",
                type: "button",
                disabled: state.busy,
                onClick: $event => (download())
              }, "Baixar boletim PDF", 8, ["disabled", "onClick"]), (enrollment().official_editions?.length)
                ? (_openBlock(), _createElementBlock("div", {
                    key: 0,
                    class: "bulletin-signed"
                  }, [_createElementVNode("h4", null, "Vias oficiais assinadas"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(enrollment().official_editions, (edition) => {
                    return (_openBlock(), _createElementBlock("button", {
                      key: edition.id,
                      class: "btn btn-secondary",
                      disabled: state.busy,
                      type: "button",
                      onClick: $event => (download(edition.id))
                    }, "Boletim oficial assinado · revisão " + _toDisplayString(edition.revision), 9, ["disabled", "onClick"]))
                  }), 128))]))
                : _createCommentVNode("", true)]))
            : _createCommentVNode("", true), (state.note)
            ? (_openBlock(), _createElementBlock("details", { key: 1 }, [_createElementVNode("summary", null, "Critérios de leitura"), _createElementVNode("p", null, _toDisplayString(state.note), 1), _createElementVNode("p", null, "Na grade, as faltas sem justificativa e as faltas justificadas aparecem separadamente.")]))
            : _createCommentVNode("", true)])], 6))
        : _createCommentVNode("", true)
    ], 8, ["aria-busy"]))
  }
},portalMail:function render(_ctx, _cache) {
  with (_ctx) {
    const { openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, toDisplayString: _toDisplayString, createElementVNode: _createElementVNode, vModelText: _vModelText, withDirectives: _withDirectives, createTextVNode: _createTextVNode, withModifiers: _withModifiers, vShow: _vShow } = _Vue

    return (_openBlock(), _createElementBlock("section", {
      class: "portal-mail panel",
      "aria-label": "E-mail institucional"
    }, [
      (m.busy||m.opening)
        ? (_openBlock(), _createElementBlock("div", {
            key: 0,
            class: "loading-strip",
            role: "status"
          }, "Abrindo a caixa institucional…"))
        : _createCommentVNode("", true),
      (m.error)
        ? (_openBlock(), _createElementBlock("p", {
            key: 1,
            class: "alert error",
            role: "alert"
          }, _toDisplayString(m.error), 1))
        : _createCommentVNode("", true),
      (m.needsPassword)
        ? (_openBlock(), _createElementBlock("form", {
            key: 2,
            class: "portal-mail-connection",
            onSubmit: _withModifiers($event => (open(true)), ["prevent"])
          }, [
            _createElementVNode("h2", null, "Conectar caixa institucional"),
            _createElementVNode("p", null, _toDisplayString(m.address), 1),
            _createElementVNode("label", { class: "field" }, [_createTextVNode("Senha da caixa institucional"), _withDirectives(_createElementVNode("input", {
              type: "password",
              "onUpdate:modelValue": $event => ((m.password) = $event),
              required: "",
              autocomplete: "current-password",
              maxlength: "512",
              disabled: m.busy
            }, null, 8, ["onUpdate:modelValue", "disabled"]), [[_vModelText, m.password]])]),
            _createElementVNode("button", {
              class: "btn btn-primary",
              disabled: m.busy
            }, "Conectar caixa", 8, ["disabled"])
          ], 40, ["onSubmit"]))
        : (m.error)
          ? (_openBlock(), _createElementBlock("button", {
              key: 3,
              class: "btn btn-secondary",
              type: "button",
              onClick: $event => (open()),
              disabled: m.busy
            }, "Abrir caixa novamente", 8, ["onClick", "disabled"]))
          : _createCommentVNode("", true),
      _withDirectives(_createElementVNode("iframe", {
        src: frame.src,
        class: "portal-mail-frame",
        title: "Caixa de e-mail institucional",
        referrerpolicy: "same-origin",
        onLoad: loaded
      }, null, 40, ["src", "onLoad"]), [[_vShow, !m.needsPassword&&!m.error]])
    ]))
  }
},portalProtocols:function render(_ctx, _cache) {
  with (_ctx) {
    const { toDisplayString: _toDisplayString, createElementVNode: _createElementVNode, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, createTextVNode: _createTextVNode, vModelText: _vModelText, withDirectives: _withDirectives, withModifiers: _withModifiers, renderList: _renderList, Fragment: _Fragment, vModelSelect: _vModelSelect } = _Vue

    return (_openBlock(), _createElementBlock("section", {
      class: "panel family-detail-panel portal-protocols",
      "aria-label": "Atendimento do colégio",
      "aria-busy": s.busy,
      "data-workspace-dirty": dirty()?'true':undefined
    }, [
      _createElementVNode("header", { class: "portal-protocols-heading" }, [_createElementVNode("div", null, [_createElementVNode("h2", {
        id: "portal-protocol-title",
        tabindex: "-1"
      }, _toDisplayString(s.view==='list'?'Fale com o colégio':s.view==='new'?'Novo protocolo':s.ticket?.subject), 1), (s.view==='list')
        ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Abra uma solicitação ou acompanhe o retorno da escola pelo número do protocolo."))
        : _createCommentVNode("", true), (s.ticket)
        ? (_openBlock(), _createElementBlock("p", { key: 1 }, [_createElementVNode("strong", null, _toDisplayString(s.ticket.number), 1), _createTextVNode(" · " + _toDisplayString(statuses[s.ticket.status]||s.ticket.status) + " · " + _toDisplayString(categories[s.ticket.category]||s.ticket.category), 1)]))
        : _createCommentVNode("", true)]), _createElementVNode("div", { class: "actions" }, [(s.view==='list' && (props.area==='teacher' || props.studentId))
        ? (_openBlock(), _createElementBlock("button", {
            key: 0,
            type: "button",
            class: "btn btn-primary",
            disabled: s.busy,
            onClick: showNew
          }, "Novo protocolo", 8, ["disabled", "onClick"]))
        : (s.view!=='list')
          ? (_openBlock(), _createElementBlock("button", {
              key: 1,
              type: "button",
              class: "btn btn-secondary",
              disabled: s.busy,
              onClick: $event => (list(s.page))
            }, "Voltar aos protocolos", 8, ["disabled", "onClick"]))
          : _createCommentVNode("", true), (chat.canOpen)
        ? (_openBlock(), _createElementBlock("button", {
            key: 2,
            type: "button",
            class: "btn btn-secondary",
            onClick: openChat
          }, "Abrir chat da escola", 8, ["onClick"]))
        : _createCommentVNode("", true)])]),
      (chat.canOpen && s.ticket && !closed())
        ? (_openBlock(), _createElementBlock("div", {
            key: 0,
            class: "portal-ticket-handoff"
          }, [_createElementVNode("p", null, "No chat da escola, informe " + _toDisplayString(s.ticket.number) + ". Para registrar uma mensagem no histórico deste protocolo, use Enviar resposta.", 1), _createElementVNode("button", {
            type: "button",
            class: "link-button",
            onClick: copyNumber
          }, "Copiar número do protocolo", 8, ["onClick"])]))
        : _createCommentVNode("", true),
      (s.busy)
        ? (_openBlock(), _createElementBlock("p", {
            key: 1,
            role: "status"
          }, "Aguarde, atualizando o atendimento…"))
        : _createCommentVNode("", true),
      (s.error)
        ? (_openBlock(), _createElementBlock("p", {
            key: 2,
            class: "alert error",
            role: "alert"
          }, _toDisplayString(s.error), 1))
        : _createCommentVNode("", true),
      (s.notice)
        ? (_openBlock(), _createElementBlock("p", {
            key: 3,
            class: "alert success",
            role: "status"
          }, _toDisplayString(s.notice), 1))
        : _createCommentVNode("", true),
      (s.view==='list')
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 4 }, [
            _createElementVNode("form", {
              class: "family-feed-search",
              onSubmit: _withModifiers($event => (list(1,true)), ["prevent"])
            }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Número do protocolo"), _withDirectives(_createElementVNode("input", {
              type: "search",
              "onUpdate:modelValue": $event => ((s.query) = $event),
              maxlength: "100",
              placeholder: "PRO-",
              disabled: s.busy
            }, null, 8, ["onUpdate:modelValue", "disabled"]), [[_vModelText, s.query]])]), _createElementVNode("button", {
              class: "btn btn-secondary",
              disabled: s.busy
            }, "Buscar", 8, ["disabled"])], 40, ["onSubmit"]),
            _createElementVNode("h3", null, "Meus protocolos"),
            (s.items.length)
              ? (_openBlock(), _createElementBlock("ul", {
                  key: 0,
                  class: "portal-ticket-list"
                }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.items, (item) => {
                  return (_openBlock(), _createElementBlock("li", { key: item.id }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(item.number), 1), _createElementVNode("button", {
                    type: "button",
                    class: "link-button",
                    "aria-label": 'Abrir '+item.number+' · '+item.subject,
                    onClick: $event => (open(item.id)),
                    disabled: s.busy
                  }, _toDisplayString(item.subject), 9, ["aria-label", "onClick", "disabled"])]), _createElementVNode("p", null, [_createTextVNode(_toDisplayString(statuses[item.status]||item.status) + " · " + _toDisplayString(categories[item.category]||item.category), 1), _createElementVNode("small", null, "Atualizado em " + _toDisplayString(date(item.updated_at)), 1)])]))
                }), 128))]))
              : (!s.busy&&!s.error)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 1,
                    class: "family-empty"
                  }, _toDisplayString(s.term?'Nenhum protocolo encontrado para esse número.':'Você ainda não tem protocolos neste contexto.'), 1))
                : _createCommentVNode("", true),
            (s.total>s.pageSize)
              ? (_openBlock(), _createElementBlock("nav", {
                  key: 2,
                  class: "family-pagination",
                  "aria-label": "Páginas de protocolos"
                }, [_createElementVNode("button", {
                  class: "btn btn-secondary",
                  disabled: s.busy||s.page<=1,
                  onClick: $event => (list(s.page-1))
                }, "Anterior", 8, ["disabled", "onClick"]), _createElementVNode("span", null, "Página " + _toDisplayString(s.page) + " de " + _toDisplayString(Math.ceil(s.total/s.pageSize)), 1), _createElementVNode("button", {
                  class: "btn btn-secondary",
                  disabled: s.busy||s.page*s.pageSize>=s.total,
                  onClick: $event => (list(s.page+1))
                }, "Próxima", 8, ["disabled", "onClick"])]))
              : _createCommentVNode("", true),
            (s.options.opening_channel)
              ? (_openBlock(), _createElementBlock("section", {
                  key: 3,
                  class: "portal-opening-channel"
                }, [_createElementVNode("h3", null, "Avisos de novos protocolos abertos pela escola"), _createElementVNode("form", {
                  class: "family-feed-search",
                  onSubmit: _withModifiers(saveOpeningChannel, ["prevent"])
                }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Quando a Secretaria abrir um atendimento para mim"), _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((s.openingChannel) = $event),
                  disabled: s.busy
                }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.options.channels, (key) => {
                  return (_openBlock(), _createElementBlock("option", {
                    key: key,
                    value: key
                  }, _toDisplayString(key==='portal'?'Somente no portal':channels[key]), 9, ["value"]))
                }), 128))], 8, ["onUpdate:modelValue", "disabled"]), [[_vModelSelect, s.openingChannel]])]), _createElementVNode("button", {
                  type: "submit",
                  class: "btn btn-secondary",
                  disabled: s.busy
                }, "Salvar preferência de abertura", 8, ["disabled"])], 40, ["onSubmit"])]))
              : _createCommentVNode("", true)
          ], 64))
        : _createCommentVNode("", true),
      (s.view==='detail' && s.ticket)
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 5 }, [_createElementVNode("div", { class: "portal-protocols-heading" }, [_createElementVNode("h3", null, "Histórico do protocolo"), _createElementVNode("button", {
            class: "btn btn-secondary",
            type: "button",
            onClick: $event => (open(s.ticket.id)),
            disabled: s.busy
          }, "Atualizar histórico", 8, ["onClick", "disabled"])]), _createElementVNode("ol", { class: "portal-ticket-history" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.ticket.history, (entry) => {
            return (_openBlock(), _createElementBlock("li", { key: entry.id }, [_createElementVNode("header", null, [_createElementVNode("strong", null, _toDisplayString(entry.author==='you'?'Você':'Escola'), 1), _createElementVNode("time", { datetime: entry.created_at }, _toDisplayString(date(entry.created_at)), 9, ["datetime"])]), _createElementVNode("p", null, _toDisplayString(entry.message), 1), (entry.attachment)
              ? (_openBlock(), _createElementBlock("button", {
                  key: 0,
                  type: "button",
                  class: "link-button",
                  disabled: s.busy,
                  onClick: $event => (attachment(entry.attachment))
                }, "Baixar anexo · " + _toDisplayString(entry.attachment.name), 9, ["disabled", "onClick"]))
              : _createCommentVNode("", true)]))
          }), 128))])], 64))
        : _createCommentVNode("", true),
      (s.optionsError)
        ? (_openBlock(), _createElementBlock("p", {
            key: 6,
            class: "alert",
            role: "status"
          }, [_createTextVNode("Preferências de contato indisponíveis. O atendimento pelo portal continua disponível. "), _createElementVNode("button", {
            type: "button",
            class: "link-button",
            onClick: options
          }, "Tentar novamente", 8, ["onClick"])]))
        : _createCommentVNode("", true),
      (s.view==='new'||(s.view==='detail'&&!closed()))
        ? (_openBlock(), _createElementBlock("form", {
            key: 7,
            class: "portal-ticket-form",
            onSubmit: _withModifiers(send, ["prevent"])
          }, [_createElementVNode("fieldset", { disabled: s.busy }, [
            _createElementVNode("legend", null, _toDisplayString(s.view==='new'?'Dados da solicitação':'Responder ao colégio'), 1),
            (s.view==='new')
              ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Categoria"), _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((s.form.category) = $event),
                  required: ""
                }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(availableCategories, (key) => {
                  return (_openBlock(), _createElementBlock("option", {
                    key: key,
                    value: key
                  }, _toDisplayString(categories[key]), 9, ["value"]))
                }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, s.form.category]])]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Assunto"), _withDirectives(_createElementVNode("input", {
                  type: "text",
                  "onUpdate:modelValue": $event => ((s.form.subject) = $event),
                  minlength: "2",
                  maxlength: "120",
                  required: ""
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, s.form.subject]])]), (s.options.channels.length>1)
                  ? (_openBlock(), _createElementBlock("label", {
                      key: 0,
                      class: "field"
                    }, [_createTextVNode("Preferência de avisos"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((s.form.channel) = $event) }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.options.channels, (key) => {
                      return (_openBlock(), _createElementBlock("option", {
                        key: key,
                        value: key
                      }, _toDisplayString(channels[key]), 9, ["value"]))
                    }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, s.form.channel]])]))
                  : _createCommentVNode("", true)], 64))
              : _createCommentVNode("", true),
            _createElementVNode("label", { class: "field" }, [_createTextVNode(_toDisplayString(s.view==='new'?'Mensagem':'Sua resposta'), 1), _withDirectives(_createElementVNode("textarea", {
              "onUpdate:modelValue": $event => ((s.form.message) = $event),
              rows: "4",
              minlength: "3",
              maxlength: "4000",
              required: ""
            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, s.form.message]])]),
            _createElementVNode("label", { class: "field" }, [_createTextVNode("Anexo (opcional)"), (_openBlock(), _createElementBlock("input", {
              key: s.fileVersion,
              type: "file",
              accept: "application/pdf,image/png,image/jpeg",
              onChange: chooseFile
            }, null, 40, ["onChange"])), _createElementVNode("small", null, [_createTextVNode("PDF, JPG ou PNG"), (s.options.max_attachment_mb)
              ? (_openBlock(), _createElementBlock("span", { key: 0 }, " de até " + _toDisplayString(s.options.max_attachment_mb) + " MB", 1))
              : _createCommentVNode("", true), _createTextVNode(".")])]),
            _createElementVNode("button", {
              type: "submit",
              class: "btn btn-primary"
            }, _toDisplayString(s.view==='new'?'Abrir protocolo':'Enviar resposta'), 1)
          ], 8, ["disabled"])], 40, ["onSubmit"]))
        : (s.view==='detail'&&closed())
          ? (_openBlock(), _createElementBlock("p", {
              key: 8,
              class: "muted"
            }, "Este protocolo foi encerrado. Seu histórico continua disponível para consulta."))
          : _createCommentVNode("", true),
      (s.ticket && !closed() && (s.options.channels.length>1 || s.ticket.preferred_channel!=='portal' || whatsappUrl))
        ? (_openBlock(), _createElementBlock("section", {
            key: 9,
            class: "portal-ticket-channels",
            "aria-label": "Canais de contato"
          }, [(!closed() && (s.options.channels.length>1 || s.ticket.preferred_channel!=='portal'))
            ? (_openBlock(), _createElementBlock("form", {
                key: 0,
                class: "family-feed-search",
                onSubmit: _withModifiers(changeChannel, ["prevent"])
              }, [_createElementVNode("label", { class: "field" }, [_createTextVNode("Preferência de avisos"), _withDirectives(_createElementVNode("select", {
                "onUpdate:modelValue": $event => ((s.form.channel) = $event),
                disabled: s.busy
              }, [(!s.options.channels.includes(s.ticket.preferred_channel))
                ? (_openBlock(), _createElementBlock("option", {
                    key: 0,
                    value: s.ticket.preferred_channel,
                    disabled: ""
                  }, _toDisplayString(channels[s.ticket.preferred_channel]) + " (indisponível)", 9, ["value"]))
                : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.options.channels, (key) => {
                return (_openBlock(), _createElementBlock("option", {
                  key: key,
                  value: key
                }, _toDisplayString(channels[key]), 9, ["value"]))
              }), 128))], 8, ["onUpdate:modelValue", "disabled"]), [[_vModelSelect, s.form.channel]])]), _createElementVNode("button", {
                class: "btn btn-secondary",
                disabled: s.busy||s.form.channel===s.ticket.preferred_channel
              }, "Salvar preferência", 8, ["disabled"])], 40, ["onSubmit"]))
            : _createCommentVNode("", true), whatsappUrl
            ? (_openBlock(), _createElementBlock("a", {
                key: 1,
                class: "btn btn-secondary",
                href: whatsappUrl,
                target: "_blank",
                rel: "noopener noreferrer"
              }, "Continuar pelo WhatsApp", 8, ["href"]))
            : _createCommentVNode("", true)]))
        : _createCommentVNode("", true)
    ], 8, ["aria-busy", "data-workspace-dirty"]))
  }
},actionDialog:function render(_ctx, _cache) {
  with (_ctx) {
    const { toDisplayString: _toDisplayString, createElementVNode: _createElementVNode, vModelText: _vModelText, withModifiers: _withModifiers, withKeys: _withKeys, withDirectives: _withDirectives, createTextVNode: _createTextVNode, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, normalizeClass: _normalizeClass } = _Vue

    return (_openBlock(), _createElementBlock("dialog", {
      class: "work-close-dialog",
      "data-confirmation": kind==='confirm' ? '' : undefined,
      "aria-labelledby": "pige-dialog-heading",
      "aria-describedby": "pige-dialog-message",
      onCancel: _withModifiers($event => (finish(false)), ["prevent"]),
      onClose: $event => (finish(false))
    }, [_createElementVNode("header", null, [_createElementVNode("h2", { id: "pige-dialog-heading" }, _toDisplayString(title), 1), _createElementVNode("button", {
      type: "button",
      class: "work-close-dismiss",
      "aria-label": "Fechar aviso",
      onClick: $event => (finish(false))
    }, "×", 8, ["onClick"])]), _createElementVNode("form", {
      novalidate: "",
      onSubmit: _withModifiers($event => (finish(true)), ["prevent"])
    }, [_createElementVNode("div", { class: "pige-dialog-body" }, [_createElementVNode("p", { id: "pige-dialog-message" }, _toDisplayString(message), 1), (kind==='prompt')
      ? (_openBlock(), _createElementBlock("label", {
          key: 0,
          class: "pige-dialog-input"
        }, [_createTextVNode(_toDisplayString(inputLabel) + " ", 1), _withDirectives(_createElementVNode("textarea", {
          "onUpdate:modelValue": $event => ((state.value) = $event),
          rows: "3",
          minlength: minimum || undefined,
          maxlength: maximum,
          required: minimum>0,
          "aria-invalid": state.error ? 'true' : undefined,
          "aria-describedby": state.error ? 'pige-dialog-error' : undefined,
          onInput: $event => (state.error=''),
          onKeydown: [_withKeys(_withModifiers($event => (finish(true)), ["ctrl","prevent"]), ["enter"]), _withKeys(_withModifiers($event => (finish(true)), ["meta","prevent"]), ["enter"])]
        }, null, 40, ["onUpdate:modelValue", "minlength", "maxlength", "required", "aria-invalid", "aria-describedby", "onInput", "onKeydown"]), [[_vModelText, state.value]])]))
      : _createCommentVNode("", true), (state.error)
      ? (_openBlock(), _createElementBlock("p", {
          key: 1,
          id: "pige-dialog-error",
          class: "pige-dialog-error",
          role: "alert"
        }, _toDisplayString(state.error), 1))
      : _createCommentVNode("", true)]), _createElementVNode("footer", null, [(kind!=='alert')
      ? (_openBlock(), _createElementBlock("button", {
          key: 0,
          type: "button",
          class: "btn btn-secondary",
          "data-dialog-back": "",
          onClick: $event => (finish(false))
        }, _toDisplayString(cancelLabel), 9, ["onClick"]))
      : _createCommentVNode("", true), _createElementVNode("button", {
      type: "submit",
      class: _normalizeClass(["btn", destructive?'work-close-confirm':'btn-primary'])
    }, _toDisplayString(confirmLabel), 3)])], 40, ["onSubmit"])], 40, ["data-confirmation", "onCancel", "onClose"]))
  }
}};
