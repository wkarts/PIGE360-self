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
},teacherPortal:function render(_ctx, _cache) {
  with (_ctx) {
    const { createElementVNode: _createElementVNode, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, toDisplayString: _toDisplayString, createTextVNode: _createTextVNode, renderList: _renderList, Fragment: _Fragment, vModelText: _vModelText, withModifiers: _withModifiers, withKeys: _withKeys, withDirectives: _withDirectives, vModelDynamic: _vModelDynamic, normalizeClass: _normalizeClass, vShow: _vShow, toHandlers: _toHandlers, mergeProps: _mergeProps, resolveComponent: _resolveComponent, createBlock: _createBlock, vModelSelect: _vModelSelect } = _Vue

    const _component_assistant_operator = _resolveComponent("assistant-operator")
    const _component_workshop_panel = _resolveComponent("workshop-panel")
    const _component_school_diary = _resolveComponent("school-diary")
    const _component_portal_mail = _resolveComponent("portal-mail")
    const _component_portal_protocols = _resolveComponent("portal-protocols")

    return (_openBlock(), _createElementBlock("div", {
      class: "family-root",
      "aria-busy": s.busy,
      onKeydown: _withKeys($event => (operator.open=false), ["esc"])
    }, [_createElementVNode("a", {
      class: "skip",
      href: "#teacher-content"
    }, "Ir para conteúdo"), (!s.ready)
      ? (_openBlock(), _createElementBlock("main", {
          key: 0,
          id: "teacher-content",
          class: "loading-screen",
          role: "status"
        }, "Carregando seu espaço…"))
      : (!s.user)
        ? (_openBlock(), _createElementBlock("main", {
            key: 1,
            id: "teacher-content",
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
              }, _toDisplayString(identity.display_name), 1))]), _createElementVNode("div", { class: "auth-copy" }, [_createElementVNode("p", { class: "eyebrow" }, "PORTAL DO PROFESSOR"), _createElementVNode("h1", null, [_createTextVNode("Seu diário"), _createElementVNode("br"), _createTextVNode("de classe.")])])]), _createElementVNode("section", { class: "auth-panel" }, [(mfa.state.challenge)
            ? (_openBlock(), _createElementBlock("section", {
                key: 0,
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
                key: 1,
                class: "auth-form",
                onSubmit: _withModifiers(login, ["prevent"])
              }, [
                _createElementVNode("header", { class: "auth-heading" }, [_createElementVNode("p", { class: "eyebrow" }, _toDisplayString(identity.display_name), 1), _createElementVNode("h2", null, "Acesso do professor"), _createElementVNode("p", { class: "muted" }, "Informe suas credenciais para continuar.")]),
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
                _createElementVNode("div", { class: "field" }, [_createElementVNode("label", { for: "teacher-password" }, "Senha"), _createElementVNode("div", { class: "password-control" }, [_withDirectives(_createElementVNode("input", {
                  id: "teacher-password",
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
                  "aria-controls": "teacher-password",
                  onClick: $event => (s.passwordVisible=!s.passwordVisible)
                }, _toDisplayString(s.passwordVisible?'Ocultar':'Mostrar'), 9, ["aria-label", "aria-pressed", "onClick"])])]),
                _createElementVNode("button", {
                  class: "btn btn-primary full",
                  disabled: s.busy
                }, [_createTextVNode(_toDisplayString(s.busy?'Autenticando…':'Entrar como professor') + " ", 1), _createElementVNode("span", { "aria-hidden": "true" }, "→")], 8, ["disabled"]),
                _createElementVNode("p", { class: "auth-help muted" }, [_createElementVNode("a", { href: "/professor/recuperar-senha" }, "Esqueci minha senha")])
              ], 40, ["onSubmit"]))])]))
        : (_openBlock(), _createElementBlock("div", {
            key: 2,
            class: _normalizeClass(["family-shell teacher-shell", {'sidebar-collapsed':s.sidebarCollapsed,'family-shell-collapsed':s.sidebarCollapsed}]),
            onKeydown: menuKey
          }, [
            (s.menuOpen)
              ? (_openBlock(), _createElementBlock("div", {
                  key: 0,
                  class: "family-shade",
                  "aria-hidden": "true",
                  onClick: $event => (toggleMenu(false))
                }, null, 8, ["onClick"]))
              : _createCommentVNode("", true),
            _createElementVNode("aside", _mergeProps({
              id: "teacher-navigation",
              class: "family-sidebar"
            }, _toHandlers(rail.events, true), {
              class: {visible:s.menuOpen},
              "aria-label": "Navegação do professor"
            }), [_createElementVNode("div", { class: "family-sidebar-brand" }, [_createElementVNode("button", {
              id: "teacher-menu-close",
              type: "button",
              class: "icon-button family-menu-close",
              "aria-label": "Fechar menu",
              onClick: $event => (toggleMenu(false))
            }, [(_openBlock(), _createElementBlock("svg", {
              class: "ui-icon",
              "aria-hidden": "true"
            }, [_createElementVNode("use", { href: "/ui-icons.svg#close" })]))], 8, ["onClick"]), _createElementVNode("a", {
              href: "#teacher-content",
              onClick: _withModifiers($event => (navigate('overview')), ["prevent"]),
              "aria-label": identity.display_name+' · Portal do Professor'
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
              : _createCommentVNode("", true)], 8, ["onClick", "aria-label"])]), _createElementVNode("div", { class: "family-sidebar-scroll" }, [_createElementVNode("nav", { "aria-label": "Página inicial" }, [_createElementVNode("button", {
              type: "button",
              title: "Visão geral",
              "aria-label": "Visão geral",
              "aria-current": s.section==='overview'?'page':undefined,
              onClick: $event => (navigate('overview'))
            }, [(_openBlock(), _createElementBlock("svg", {
              class: "ui-icon",
              "aria-hidden": "true"
            }, [_createElementVNode("use", { href: "/ui-icons.svg#dashboard" })])), _createElementVNode("span", null, "Visão geral")], 8, ["aria-current", "onClick"])]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(sidebarGroups(), (group) => {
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
                  disabled: s.busy || unavailable(item.id),
                  onClick: $event => (openTask(item.id))
                }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true"
                }, [_createElementVNode("use", { href: '/ui-icons.svg#'+item.icon }, null, 8, ["href"])])), _createElementVNode("span", null, _toDisplayString(item.label), 1)], 8, ["title", "aria-label", "aria-current", "disabled", "onClick"]))
              }), 128))], 8, ["id", "aria-label", "popover", "data-rail-open"]), [[_vShow, rail.groupOpen(group.id)]])]))
            }), 128))]), _createElementVNode("footer", { class: "family-sidebar-footer" }, [_createTextVNode(_toDisplayString(identity.short_name), 1), _createElementVNode("small", null, "Portal do Professor")])], 16),
            _createElementVNode("button", {
              type: "button",
              class: "icon-button family-rail-toggle sidebar-edge-toggle",
              "aria-label": s.sidebarCollapsed?'Expandir menu lateral':'Recolher menu lateral',
              title: s.sidebarCollapsed?'Expandir menu lateral':'Recolher menu lateral',
              "aria-controls": "teacher-navigation",
              "aria-expanded": !s.sidebarCollapsed,
              onClick: toggleSidebar
            }, [(_openBlock(), _createElementBlock("svg", {
              class: "ui-icon",
              "aria-hidden": "true"
            }, [_createElementVNode("use", { href: "/ui-icons.svg#sidebar-toggle" })]))], 8, ["aria-label", "title", "aria-expanded", "onClick"]),
            _createElementVNode("div", {
              class: "family-main",
              inert: s.menuOpen?true:undefined
            }, [
              _createElementVNode("header", { class: "family-header" }, [_createElementVNode("button", {
                id: "teacher-menu-toggle",
                type: "button",
                class: "icon-button family-menu-toggle",
                "aria-label": "Abrir menu",
                "aria-controls": "teacher-navigation",
                "aria-expanded": s.menuOpen,
                onClick: $event => (toggleMenu(true))
              }, [(_openBlock(), _createElementBlock("svg", {
                class: "ui-icon",
                "aria-hidden": "true"
              }, [_createElementVNode("use", { href: "/ui-icons.svg#menu" })]))], 8, ["aria-expanded", "onClick"]), _createElementVNode("div", { class: "family-header-school" }, [_createElementVNode("small", null, "INSTITUIÇÃO ATIVA"), (s.schools.length>1)
                ? (_openBlock(), _createElementBlock("select", {
                    key: 0,
                    "aria-label": "Selecionar instituição",
                    value: s.schoolId,
                    disabled: s.busy,
                    onChange: selectSchool
                  }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.schools, (item) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: item.id,
                      value: item.id
                    }, _toDisplayString(item.name), 9, ["value"]))
                  }), 128))], 40, ["value", "disabled", "onChange"]))
                : (_openBlock(), _createElementBlock("strong", { key: 1 }, _toDisplayString(s.schools[0]?.name || identity.display_name), 1))]), _createElementVNode("div", { class: "family-account" }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(s.user.name), 1), _createElementVNode("small", null, _toDisplayString(s.user.role==='instructor'?'Professor de Oficina':'Professor'), 1)]), _createElementVNode("span", {
                class: "family-avatar",
                title: s.user.name,
                "aria-hidden": "true"
              }, _toDisplayString(initials(s.user.name)), 9, ["title"]), _createElementVNode("button", {
                type: "button",
                class: "icon-button",
                "aria-label": "Sair",
                title: "Sair",
                disabled: s.busy,
                onClick: logout
              }, [(_openBlock(), _createElementBlock("svg", {
                class: "ui-icon",
                "aria-hidden": "true"
              }, [_createElementVNode("use", { href: "/ui-icons.svg#logout" })]))], 8, ["disabled", "onClick"])])]),
              _createElementVNode("div", { class: "work-tabs teacher-tabs" }, [_createElementVNode("div", {
                class: "work-tabs-list",
                role: "tablist",
                "aria-label": "Tarefas abertas",
                onKeydown: tabKeys
              }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.tabs, (id) => {
                return (_openBlock(), _createElementBlock("div", {
                  key: id,
                  class: _normalizeClass(["work-tab", {current:s.section===id}])
                }, [_createElementVNode("button", {
                  type: "button",
                  role: "tab",
                  id: 'teacher-tab-'+id,
                  "aria-selected": s.section===id,
                  tabindex: s.section===id?0:-1,
                  "aria-controls": "teacher-view",
                  title: id==='overview' && s.tabs.length>1?'Duplo clique para fechar as outras guias':undefined,
                  onClick: $event => (navigate(id,false)),
                  onDblclick: $event => (id==='overview' && closeTabs())
                }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true",
                  focusable: "false"
                }, [_createElementVNode("use", { href: '/ui-icons.svg#'+tabIcon(id) }, null, 8, ["href"])])), _createElementVNode("span", null, _toDisplayString(title(id)), 1)], 40, ["id", "aria-selected", "tabindex", "title", "onClick", "onDblclick"]), (id!=='overview')
                  ? (_openBlock(), _createElementBlock("button", {
                      key: 0,
                      type: "button",
                      class: "work-tab-close",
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
                    class: "icon-button teacher-close-others",
                    "aria-label": "Fechar outras guias",
                    title: "Fechar outras guias",
                    onClick: $event => (closeTabs())
                  }, [(_openBlock(), _createElementBlock("svg", {
                    class: "ui-icon",
                    "aria-hidden": "true"
                  }, [_createElementVNode("use", { href: "/ui-icons.svg#close-tabs" })]))], 8, ["onClick"]))
                : _createCommentVNode("", true)]),
              _createElementVNode("main", {
                id: "teacher-content",
                class: "family-content teacher-content",
                tabindex: "-1"
              }, [_createElementVNode("div", {
                id: "teacher-view",
                role: "tabpanel",
                "aria-labelledby": 'teacher-tab-'+s.section
              }, [
                (operator.open)
                  ? (_openBlock(), _createElementBlock("section", { key: 0 }, [(_openBlock(), _createBlock(_component_assistant_operator, {
                      docked: "",
                      close: ()=>{operator.open=false},
                      key: s.schoolId,
                      root: '/schools/'+s.schoolId,
                      transport: operatorTransport,
                      download: download,
                      label: "Portal · instituição ativa"
                    }, null, 8, ["close", "root", "transport", "download"]))]))
                  : _createCommentVNode("", true),
                _createElementVNode("div", { class: "page-header" }, [_createElementVNode("div", null, [_createElementVNode("p", { class: "breadcrumb" }, "Portal do professor / " + _toDisplayString(title(s.section)), 1), _createElementVNode("h1", {
                  id: "teacher-title",
                  tabindex: "-1"
                }, _toDisplayString(title(s.section)), 1)]), (s.section!=='help')
                  ? (_openBlock(), _createElementBlock("button", {
                      key: 0,
                      type: "button",
                      class: "btn btn-secondary",
                      onClick: $event => (navigate('help'))
                    }, "Guia de uso", 8, ["onClick"]))
                  : _createCommentVNode("", true)]),
                (s.error)
                  ? (_openBlock(), _createElementBlock("p", {
                      key: 1,
                      class: "alert error",
                      role: "alert"
                    }, [_createTextVNode(_toDisplayString(s.error) + " ", 1), _createElementVNode("button", {
                      class: "link-button",
                      disabled: s.busy,
                      onClick: $event => (run(retry))
                    }, "Tentar novamente", 8, ["disabled", "onClick"])]))
                  : _createCommentVNode("", true),
                (!s.schools.length&&!s.error&&!s.busy)
                  ? (_openBlock(), _createElementBlock("p", {
                      key: 2,
                      class: "alert"
                    }, "Peça à Secretaria que vincule sua conta de Professor à instituição."))
                  : _createCommentVNode("", true),
                (s.section==='workshops')
                  ? (_openBlock(), _createBlock(_component_workshop_panel, {
                      key: s.schoolId,
                      area: "teacher",
                      "school-id": s.schoolId,
                      request: mail.request
                    }, null, 8, ["school-id", "request"]))
                  : _createCommentVNode("", true),
                (s.section==='overview')
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 4,
                      class: "welcome-card"
                    }, [_createElementVNode("div", null, [
                      _createElementVNode("p", { class: "eyebrow" }, "ROTINA DOCENTE"),
                      _createElementVNode("h2", null, "Olá, " + _toDisplayString(s.user.name.split(' ')[0]) + ".", 1),
                      (available('agenda') && available('diary'))
                        ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Consulte a programação e registre aulas, chamadas e avaliações das suas turmas."))
                        : (navigation().some(item=>!['overview','support'].includes(item.id)))
                          ? (_openBlock(), _createElementBlock("p", { key: 1 }, "Consulte as rotinas liberadas pela escola para o seu acesso."))
                          : (s.schoolId && !s.busy)
                            ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Ainda não há rotinas liberadas para esta conta. Solicite a liberação à coordenação."))
                            : _createCommentVNode("", true),
                      (navigation().length>1)
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 3,
                            class: "actions"
                          }, [
                            (available('diary') && s.agenda?.diaries.length)
                              ? (_openBlock(), _createElementBlock("button", {
                                  key: 0,
                                  class: "btn btn-primary",
                                  onClick: $event => (navigate('diary'))
                                }, "Acessar meus diários", 8, ["onClick"]))
                              : _createCommentVNode("", true),
                            (available('agenda'))
                              ? (_openBlock(), _createElementBlock("button", {
                                  key: 1,
                                  class: _normalizeClass(["btn", available('diary') && s.agenda?.diaries.length?'btn-secondary':'btn-primary']),
                                  onClick: $event => (navigate('agenda'))
                                }, "Consultar programação", 10, ["onClick"]))
                              : _createCommentVNode("", true),
                            (available('support'))
                              ? (_openBlock(), _createElementBlock("button", {
                                  key: 2,
                                  class: "btn btn-secondary",
                                  onClick: $event => (navigate('support'))
                                }, "Fale com o colégio", 8, ["onClick"]))
                              : _createCommentVNode("", true),
                            (!available('agenda') && !(available('diary') && s.agenda?.diaries.length))
                              ? (_openBlock(), _createElementBlock(_Fragment, { key: 3 }, [(available('news'))
                                  ? (_openBlock(), _createElementBlock("button", {
                                      key: 0,
                                      class: "btn btn-primary",
                                      onClick: $event => (navigate('news'))
                                    }, "Consultar avisos", 8, ["onClick"]))
                                  : _createCommentVNode("", true), (available('webmail'))
                                  ? (_openBlock(), _createElementBlock("button", {
                                      key: 1,
                                      class: "btn btn-secondary",
                                      onClick: $event => (navigate('webmail'))
                                    }, "Abrir caixa institucional", 8, ["onClick"]))
                                  : _createCommentVNode("", true)], 64))
                              : _createCommentVNode("", true)
                          ]))
                        : _createCommentVNode("", true)
                    ])]))
                  : _createCommentVNode("", true),
                (s.section==='overview' && s.agenda)
                  ? (_openBlock(), _createElementBlock("div", {
                      key: 5,
                      class: "stats-grid portal-stats teacher-stats"
                    }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(metrics(), (metric) => {
                      return (_openBlock(), _createElementBlock("article", {
                        key: metric.label,
                        class: "stat-card"
                      }, [
                        _createElementVNode("span", null, _toDisplayString(metric.label), 1),
                        _createElementVNode("i", { "aria-hidden": "true" }, [(_openBlock(), _createElementBlock("svg", { class: "ui-icon" }, [_createElementVNode("use", { href: '/ui-icons.svg#'+metric.icon }, null, 8, ["href"])]))]),
                        _createElementVNode("strong", null, _toDisplayString(metric.value), 1),
                        _createElementVNode("small", null, _toDisplayString(metric.caption), 1)
                      ]))
                    }), 128))]))
                  : _createCommentVNode("", true),
                (s.section==='overview'&&s.supplyPlaces.length&&s.agenda?.assignments.length)
                  ? (_openBlock(), _createElementBlock("details", {
                      key: 6,
                      class: "panel"
                    }, [_createElementVNode("summary", null, "Solicitar material para minha turma"), _createElementVNode("form", {
                      class: "form-grid",
                      onSubmit: _withModifiers($event => (run(requestSupply)), ["prevent"]),
                      onInput: $event => {s.supply.key='';s.supplyProtocol=''}
                    }, [
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Turma"), _withDirectives(_createElementVNode("select", {
                        "onUpdate:modelValue": $event => ((s.supply.class_id) = $event),
                        required: ""
                      }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.agenda.assignments, (a) => {
                        return (_openBlock(), _createElementBlock("option", { value: a.class_group_id }, _toDisplayString(a.class_name) + " · " + _toDisplayString(a.subject_name), 9, ["value"]))
                      }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, s.supply.class_id]])]),
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Almoxarifado"), _withDirectives(_createElementVNode("select", {
                        required: "",
                        "onUpdate:modelValue": $event => ((s.supply.location_id) = $event)
                      }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.supplyPlaces, (l) => {
                        return (_openBlock(), _createElementBlock("option", { value: l.id }, _toDisplayString(l.name), 9, ["value"]))
                      }), 256))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, s.supply.location_id]])]),
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Descrição do material"), _withDirectives(_createElementVNode("input", {
                        required: "",
                        "onUpdate:modelValue": $event => ((s.supply.description) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, s.supply.description]])]),
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Quantidade"), _withDirectives(_createElementVNode("input", {
                        required: "",
                        type: "number",
                        min: "0.001",
                        step: "0.001",
                        "onUpdate:modelValue": $event => ((s.supply.quantity) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, s.supply.quantity]])]),
                      _createElementVNode("label", { class: "field" }, [_createTextVNode("Finalidade"), _withDirectives(_createElementVNode("input", {
                        required: "",
                        "onUpdate:modelValue": $event => ((s.supply.reason) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, s.supply.reason]])]),
                      _createElementVNode("button", {
                        class: "btn btn-primary",
                        disabled: s.busy
                      }, "Enviar solicitação", 8, ["disabled"])
                    ], 40, ["onSubmit", "onInput"]), (s.supplyProtocol)
                      ? (_openBlock(), _createElementBlock("p", {
                          key: 0,
                          role: "status"
                        }, "Protocolo " + _toDisplayString(s.supplyProtocol), 1))
                      : _createCommentVNode("", true)]))
                  : _createCommentVNode("", true),
                (s.agenda && ['overview','agenda','materials'].includes(s.section))
                  ? (_openBlock(), _createElementBlock("div", {
                      key: 7,
                      class: _normalizeClass(["teacher-overview", {'dashboard-grid':s.section==='overview' && available('agenda') && available('diary')}])
                    }, [(available('diary') && s.section!=='agenda')
                      ? (_openBlock(), _createElementBlock("section", {
                          key: 0,
                          class: "panel"
                        }, [_createElementVNode("div", { class: "panel-header" }, [_createElementVNode("h2", null, "Minhas turmas")]), (!s.agenda.assignments.length)
                          ? (_openBlock(), _createElementBlock("p", {
                              key: 0,
                              class: "family-empty"
                            }, "A Coordenação precisa associar seu cadastro à turma e à disciplina no Diário Escolar."))
                          : _createCommentVNode("", true), _createElementVNode("ul", { class: "teacher-list" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.agenda.assignments, (a) => {
                          return (_openBlock(), _createElementBlock("li", {
                            key: a.id,
                            class: "family-attention"
                          }, [
                            _createElementVNode("h3", null, _toDisplayString(a.class_name) + " · " + _toDisplayString(a.subject_name), 1),
                            _createElementVNode("p", null, _toDisplayString([a.shift_name,a.year_name].filter(Boolean).join(' · ')), 1),
                            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.agenda.diaries.filter(item=>item.teacher_assignment_id===a.id), (d) => {
                              return (_openBlock(), _createElementBlock("div", {
                                key: d.id,
                                class: "actions teacher-class-actions"
                              }, [_createElementVNode("button", {
                                class: "btn btn-secondary",
                                onClick: $event => (openDiary(d.id,s.section==='materials'?'materials':'diaries'))
                              }, _toDisplayString(s.section==='materials'?'Abrir materiais':'Abrir diário') + " · " + _toDisplayString(d.component), 9, ["onClick"]), (s.section==='overview' && can('diary.attendance'))
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 0,
                                    class: "btn btn-secondary",
                                    onClick: $event => (openDiary(d.id,'attendance'))
                                  }, "Fazer chamada · " + _toDisplayString(d.component), 9, ["onClick"]))
                                : _createCommentVNode("", true), (s.section==='overview' && can('diary.write'))
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 1,
                                    class: "btn btn-secondary",
                                    onClick: $event => (openDiary(d.id,'planning'))
                                  }, "Planejar aula · " + _toDisplayString(d.component), 9, ["onClick"]))
                                : _createCommentVNode("", true)]))
                            }), 128)),
                            (!s.agenda.diaries.some(d=>d.teacher_assignment_id===a.id))
                              ? (_openBlock(), _createElementBlock("small", { key: 0 }, "Peça à Coordenação que abra o diário desta turma e o vincule à sua atribuição."))
                              : _createCommentVNode("", true)
                          ]))
                        }), 128))])]))
                      : _createCommentVNode("", true), (available('agenda') && s.section!=='materials')
                      ? (_openBlock(), _createElementBlock("section", {
                          key: 1,
                          class: "panel"
                        }, [_createElementVNode("div", { class: "panel-header teacher-week" }, [_createElementVNode("div", null, [_createElementVNode("h2", null, "Programação da semana"), _createElementVNode("p", { class: "muted" }, _toDisplayString(date(s.agenda.starts_on)) + " a " + _toDisplayString(date(s.agenda.ends_on)), 1)]), _createElementVNode("label", { class: "field" }, [_createTextVNode("Semana de"), _withDirectives(_createElementVNode("input", {
                          type: "date",
                          "onUpdate:modelValue": $event => ((s.week) = $event),
                          disabled: s.busy,
                          onChange: $event => (run(agenda))
                        }, null, 40, ["onUpdate:modelValue", "disabled", "onChange"]), [[_vModelText, s.week]])])]), (!s.agenda.events.length)
                          ? (_openBlock(), _createElementBlock("p", {
                              key: 0,
                              class: "family-empty"
                            }, "Nenhuma aula registrada ou avaliação marcada para esta semana."))
                          : _createCommentVNode("", true), _createElementVNode("ul", { class: "teacher-list" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.agenda.events, (e) => {
                          return (_openBlock(), _createElementBlock("li", {
                            key: e.kind+e.id,
                            class: "family-post"
                          }, [(_openBlock(), _createElementBlock("svg", {
                            class: "ui-icon",
                            "aria-hidden": "true"
                          }, [_createElementVNode("use", { href: '/ui-icons.svg#'+(e.kind==='Avaliação'?'enrollment':'academic') }, null, 8, ["href"])])), _createElementVNode("div", null, [_createElementVNode("small", null, _toDisplayString(date(e.date)) + " · " + _toDisplayString(e.kind), 1), _createElementVNode("h3", null, _toDisplayString(e.title), 1), _createElementVNode("p", null, _toDisplayString(group(e.diary_id)), 1)])]))
                        }), 128))])]))
                      : _createCommentVNode("", true)], 2))
                  : _createCommentVNode("", true),
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(diaryTasks, (task) => {
                  return (_openBlock(), _createElementBlock(_Fragment, { key: task.id }, [(s.section===task.id && available(task.id))
                    ? (_openBlock(), _createElementBlock("section", {
                        key: 0,
                        class: "panel"
                      }, [_createElementVNode("header", { class: "panel-header" }, [_createElementVNode("h2", null, "Escolha a turma e o componente")]), (s.agenda?.diaries.length)
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 0,
                            class: "teacher-task-list"
                          }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.agenda.diaries, (d) => {
                            return (_openBlock(), _createElementBlock("button", {
                              key: d.id,
                              type: "button",
                              class: "btn btn-secondary",
                              onClick: $event => (openDiary(d.id,task.tab))
                            }, _toDisplayString(group(d.id)) + " · " + _toDisplayString(s.agenda.assignments.find(item=>item.id===d.teacher_assignment_id)?.year_name), 9, ["onClick"]))
                          }), 128))]))
                        : (_openBlock(), _createElementBlock("p", {
                            key: 1,
                            class: "family-empty"
                          }, "A coordenação precisa vincular um diário à sua atribuição para habilitar esta rotina."))]))
                    : _createCommentVNode("", true)], 64))
                }), 128)),
                (s.tabs.includes('diary') && s.agenda?.diaries.length && available('diary'))
                  ? _withDirectives((_openBlock(), _createElementBlock("section", {
                      key: 8,
                      id: "teacher-diary",
                      "aria-label": "Diário de classe"
                    }, [(_openBlock(), _createBlock(_component_school_diary, {
                      onBusyChange: $event => (s.diaryLoading=$event),
                      "school-name": s.schools.find(item=>item.id===s.schoolId)?.name,
                      key: s.schoolId,
                      "school-id": s.schoolId,
                      permissions: s.user.permissions,
                      "teacher-portal": true,
                      "allow-materials": available('materials'),
                      "requested-diary": s.requestedDiary
                    }, null, 8, ["onBusyChange", "school-name", "school-id", "permissions", "teacher-portal", "allow-materials", "requested-diary"]))], 512)), [[_vShow, s.section==='diary']])
                  : _createCommentVNode("", true),
                (s.section==='news' && available('news'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 9,
                      class: "panel"
                    }, [
                      _createElementVNode("div", { class: "panel-header" }, [_createElementVNode("h2", null, "Comunicados da escola")]),
                      (!s.news.length&&!s.busy&&!s.error)
                        ? (_openBlock(), _createElementBlock("p", {
                            key: 0,
                            class: "family-empty"
                          }, "Nenhuma publicação disponível."))
                        : _createCommentVNode("", true),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(s.news, (item) => {
                        return (_openBlock(), _createElementBlock("article", {
                          key: item.id,
                          class: "family-post"
                        }, [(_openBlock(), _createElementBlock("svg", {
                          class: "ui-icon",
                          "aria-hidden": "true"
                        }, [_createElementVNode("use", { href: "/ui-icons.svg#bell" })])), _createElementVNode("div", null, [_createElementVNode("h3", null, _toDisplayString(item.title), 1), _createElementVNode("p", { class: "family-post-content" }, _toDisplayString(item.content||item.summary), 1)])]))
                      }), 128)),
                      (s.newsTotal>10)
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 1,
                            class: "family-pagination"
                          }, [_createElementVNode("button", {
                            class: "btn btn-secondary",
                            disabled: s.busy||s.newsPage===1,
                            onClick: $event => (run(()=>publications(s.newsPage-1)))
                          }, "Anterior", 8, ["disabled", "onClick"]), _createElementVNode("span", null, "Página " + _toDisplayString(s.newsPage), 1), _createElementVNode("button", {
                            class: "btn btn-secondary",
                            disabled: s.busy||s.newsPage*10>=s.newsTotal,
                            onClick: $event => (run(()=>publications(s.newsPage+1)))
                          }, "Próxima", 8, ["disabled", "onClick"])]))
                        : _createCommentVNode("", true)
                    ]))
                  : _createCommentVNode("", true),
                (s.tabs.includes('webmail') && available('webmail'))
                  ? _withDirectives((_openBlock(), _createElementBlock("section", {
                      key: 10,
                      "aria-label": "E-mail institucional"
                    }, [(_openBlock(), _createBlock(_component_portal_mail, {
                      key: s.schoolId,
                      "school-id": s.schoolId,
                      request: mail.request
                    }, null, 8, ["school-id", "request"]))], 512)), [[_vShow, s.section==='webmail']])
                  : _createCommentVNode("", true),
                (s.tabs.includes('support') && available('support'))
                  ? _withDirectives((_openBlock(), _createElementBlock("div", {
                      key: 11,
                      id: "teacher-protocols"
                    }, [(_openBlock(), _createBlock(_component_portal_protocols, {
                      key: s.user.id+':'+s.schoolId,
                      area: "teacher",
                      "school-id": s.schoolId,
                      request: mail.request,
                      download: download
                    }, null, 8, ["school-id", "request", "download"]))], 512)), [[_vShow, s.section==='support']])
                  : _createCommentVNode("", true),
                (s.section==='help')
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 12,
                      class: "panel family-detail-panel teacher-guide"
                    }, [_createElementVNode("h2", null, "Guia de uso do diário"), _createElementVNode("div", { class: "teacher-guide-content" }, [_createElementVNode("ol", null, [
                      _createElementVNode("li", null, [_createTextVNode("Na Visão geral, localize a turma e a disciplina em "), _createElementVNode("strong", null, "Minhas turmas"), _createTextVNode(". A coordenação confere o vínculo no Diário Escolar.")]),
                      _createElementVNode("li", null, [
                        _createTextVNode("Use "),
                        _createElementVNode("strong", null, "Planejar aula"),
                        _createTextVNode(" para preparar o planejamento. Para registrar uma aula ou consultar seu conteúdo, escolha "),
                        _createElementVNode("strong", null, "Abrir diário"),
                        _createTextVNode(".")
                      ]),
                      _createElementVNode("li", null, [_createTextVNode("Use "), _createElementVNode("strong", null, "Fazer chamada"), _createTextVNode(", selecione a aula e registre a frequência dos alunos. Confira os lançamentos antes de salvar.")]),
                      _createElementVNode("li", null, [
                        _createTextVNode("Em "),
                        _createElementVNode("strong", null, "Avaliações e recuperação"),
                        _createTextVNode(", crie a avaliação e escolha o período. Em "),
                        _createElementVNode("strong", null, "Lançamento de notas"),
                        _createTextVNode(", abra a avaliação, preencha as notas ou conceitos de cada aluno e salve os resultados.")
                      ]),
                      _createElementVNode("li", null, [
                        _createTextVNode("Em "),
                        _createElementVNode("strong", null, "Atividades e trabalhos"),
                        _createTextVNode(", publique um material para a turma ou para um aluno. Em "),
                        _createElementVNode("strong", null, "Boletins da turma"),
                        _createTextVNode(", selecione o aluno para consultar e baixar os resultados publicados do seu componente.")
                      ]),
                      _createElementVNode("li", null, [
                        _createTextVNode("Consulte aulas e avaliações em "),
                        _createElementVNode("strong", null, "Minha programação"),
                        _createTextVNode(". O campo "),
                        _createElementVNode("strong", null, "Semana de"),
                        _createTextVNode(" muda o período exibido.")
                      ]),
                      _createElementVNode("li", null, [_createTextVNode("As rotinas que aparecem no menu dependem da liberação da escola. A opção "), _createElementVNode("strong", null, "E-mail"), _createTextVNode(" exige uma caixa institucional vinculada à sua conta.")])
                    ]), _createElementVNode("figure", null, [_createElementVNode("a", {
                      href: "/guia/professor.webp",
                      target: "_blank",
                      rel: "noopener",
                      "aria-label": "Ampliar imagem de Minhas turmas (nova aba)"
                    }, [_createElementVNode("img", {
                      src: "/guia/professor.webp",
                      width: "646",
                      height: "206",
                      loading: "lazy",
                      alt: "Exemplo de Minhas turmas com os botões Abrir diário, Fazer chamada e Planejar aula para Ciências."
                    })]), _createElementVNode("figcaption", null, "Atalhos da turma e da disciplina.")])])]))
                  : _createCommentVNode("", true)
              ], 8, ["aria-labelledby"])]),
              _createElementVNode("footer", { class: "family-footer" }, [
                _createTextVNode(_toDisplayString(identity.display_name), 1),
                _createElementVNode("span", null, "Portal do Professor"),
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
          ], 42, ["onKeydown"]))], 40, ["aria-busy", "onKeydown"]))
  }
},diary:function render(_ctx, _cache) {
  with (_ctx) {
    const { toDisplayString: _toDisplayString, openBlock: _openBlock, createElementBlock: _createElementBlock, createCommentVNode: _createCommentVNode, createElementVNode: _createElementVNode, renderList: _renderList, Fragment: _Fragment, withModifiers: _withModifiers, vModelSelect: _vModelSelect, withDirectives: _withDirectives, createTextVNode: _createTextVNode, vModelText: _vModelText, vModelCheckbox: _vModelCheckbox, withKeys: _withKeys, normalizeClass: _normalizeClass } = _Vue

    return (_openBlock(), _createElementBlock("section", {
      class: "diary-workspace",
      "aria-label": "Diário Escolar Digital",
      "aria-busy": state.busy,
      "data-workspace-dirty": workspaceDirty
    }, [(state.error)
      ? (_openBlock(), _createElementBlock("div", {
          key: 0,
          class: "alert error",
          role: "alert"
        }, _toDisplayString(state.error), 1))
      : _createCommentVNode("", true), (state.notice)
      ? (_openBlock(), _createElementBlock("div", {
          key: 1,
          class: "alert success",
          role: "status"
        }, _toDisplayString(state.notice), 1))
      : _createCommentVNode("", true), _createElementVNode("fieldset", {
      onInput: markDraft,
      disabled: state.busy,
      class: "portal-fieldset"
    }, [
      _createElementVNode("section", { class: "panel x-card diary-navigation" }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("div", { class: "diary-context" }, [(state.selected && !['dashboard','setup'].includes(state.tab))
        ? (_openBlock(), _createElementBlock("strong", { key: 0 }, _toDisplayString(state.selected.class_name) + " · " + _toDisplayString(state.selected.component_name) + " · " + _toDisplayString(state.selected.year_name), 1))
        : (_openBlock(), _createElementBlock("strong", { key: 1 }, _toDisplayString(pilot?props.schoolName:'Rotina pedagógica'), 1)), (state.selected && !['dashboard','setup'].includes(state.tab))
        ? (_openBlock(), _createElementBlock("button", {
            key: 2,
            class: "link-button",
            onClick: chooseAnother
          }, "Trocar diário", 8, ["onClick"]))
        : _createCommentVNode("", true)]), _createElementVNode("button", {
        class: "btn btn-secondary small-button",
        onClick: load
      }, "Atualizar", 8, ["onClick"])]), pilot
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("nav", {
            class: "diary-links",
            "aria-label": "Áreas do Diário"
          }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(navigation, (group) => {
            return (_openBlock(), _createElementBlock("a", {
              key: group.label,
              href: pageLink(group.pages[0].id),
              onClick: _withModifiers($event => (go(group.pages[0].id)), ["exact","prevent"]),
              "aria-current": group.label===activeGroup?.label?'true':null
            }, _toDisplayString(group.label), 9, ["href", "onClick", "aria-current"]))
          }), 128))]), activeGroup
            ? (_openBlock(), _createElementBlock("nav", {
                key: 0,
                class: "diary-links",
                "aria-label": "Subguias do Diário"
              }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(activeGroup.pages, (page) => {
                return (_openBlock(), _createElementBlock("a", {
                  key: page.id,
                  href: pageLink(page.id),
                  onClick: _withModifiers($event => (go(page.id)), ["exact","prevent"]),
                  "aria-current": state.page===page.id?'page':null
                }, _toDisplayString(page.label), 9, ["href", "onClick", "aria-current"]))
              }), 128))]))
            : _createCommentVNode("", true)], 64))
        : (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [_createElementVNode("label", { class: "diary-tab-picker" }, [_createTextVNode("Área do Diário "), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.tab) = $event) }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(tabOptions, ([tab,caption]) => {
            return (_openBlock(), _createElementBlock("option", {
              key: tab,
              value: tab
            }, _toDisplayString(caption), 9, ["value"]))
          }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.tab]])]), _createElementVNode("nav", {
            "aria-label": "Áreas do Diário",
            class: "diary-main-tabs"
          }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(tabOptions, ([tab,caption]) => {
            return (_openBlock(), _createElementBlock("button", {
              key: tab,
              "aria-pressed": state.tab===tab,
              onClick: $event => (state.tab=tab)
            }, _toDisplayString(caption), 9, ["aria-pressed", "onClick"]))
          }), 128))])], 64))]),
      (state.selected&&!inYear(state.selected))
        ? (_openBlock(), _createElementBlock("p", {
            key: 0,
            class: "alert warning"
          }, "O diário de " + _toDisplayString(state.selected.year_name) + " continua aberto para preservar a edição. Salve suas alterações e use Trocar diário para consultar o ano selecionado.", 1))
        : _createCommentVNode("", true),
      (!pilot && !props.teacherPortal && state.selected && state.tab==='diaries')
        ? (_openBlock(), _createElementBlock("nav", {
            key: 1,
            class: "diary-subtabs",
            "aria-label": "Trabalho com a turma"
          }, [
            _createElementVNode("button", {
              "aria-pressed": state.lessonSection==='diaries',
              onClick: $event => (state.lessonSection='diaries')
            }, "Aulas e chamada", 8, ["aria-pressed", "onClick"]),
            _createElementVNode("button", {
              "aria-pressed": state.lessonSection==='attendance',
              onClick: $event => (state.lessonSection='attendance')
            }, "Frequência", 8, ["aria-pressed", "onClick"]),
            (can('diary.reports'))
              ? (_openBlock(), _createElementBlock("button", {
                  key: 0,
                  "aria-pressed": state.lessonSection==='reports',
                  onClick: $event => (state.lessonSection='reports')
                }, "Relatórios", 8, ["aria-pressed", "onClick"]))
              : _createCommentVNode("", true),
            _createElementVNode("button", {
              "aria-pressed": state.lessonSection==='review',
              onClick: $event => (state.lessonSection='review')
            }, "Revisão e fechamento", 8, ["aria-pressed", "onClick"])
          ]))
        : _createCommentVNode("", true),
      (!pilot && !props.teacherPortal && state.selected && state.tab==='assessments')
        ? (_openBlock(), _createElementBlock("nav", {
            key: 2,
            class: "diary-subtabs",
            "aria-label": "Etapas da avaliação"
          }, [_createElementVNode("button", {
            "aria-pressed": state.assessmentSection==='assessments',
            onClick: $event => (state.assessmentSection='assessments')
          }, "Avaliações e notas", 8, ["aria-pressed", "onClick"]), _createElementVNode("button", {
            "aria-pressed": state.assessmentSection==='results',
            onClick: $event => (state.assessmentSection='results')
          }, "Resultados do período", 8, ["aria-pressed", "onClick"]), (can('diary.configure'))
            ? (_openBlock(), _createElementBlock("button", {
                key: 0,
                "aria-pressed": state.assessmentSection==='rules',
                onClick: $event => (state.assessmentSection='rules')
              }, "Regra de avaliação", 8, ["aria-pressed", "onClick"]))
            : _createCommentVNode("", true)]))
        : _createCommentVNode("", true),
      (state.selected && props.teacherPortal && state.tab==='bulletins' && can('diary.reports'))
        ? (_openBlock(), _createElementBlock("section", {
            key: 3,
            class: "panel x-card"
          }, [_createElementVNode("h2", null, "Boletim do componente"), (state.selected)
            ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("p", null, _toDisplayString(state.selected.class_name) + " · " + _toDisplayString(state.selected.component_name) + " · " + _toDisplayString(state.selected.year_name), 1), _createElementVNode("label", { class: "field" }, [_createTextVNode("Aluno do diário"), _withDirectives(_createElementVNode("select", {
                "onUpdate:modelValue": $event => ((state.bulletinEnrollment) = $event),
                onChange: $event => (readBulletin())
              }, [_createElementVNode("option", { value: "" }, "Selecione o aluno"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.selected.roster, (r) => {
                return (_openBlock(), _createElementBlock("option", {
                  key: r.enrollment_id,
                  value: r.enrollment_id
                }, _toDisplayString(r.name) + " · " + _toDisplayString(r.number), 9, ["value"]))
              }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.bulletinEnrollment]])]), (state.bulletin)
                ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                    _createElementVNode("h3", null, _toDisplayString(state.bulletin.student_name), 1),
                    (!state.bulletin.subjects.length)
                      ? (_openBlock(), _createElementBlock("p", {
                          key: 0,
                          role: "status"
                        }, "O componente ainda não tem resultados publicados para este aluno."))
                      : _createCommentVNode("", true),
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.bulletin.subjects, (subject) => {
                      return (_openBlock(), _createElementBlock("div", {
                        key: subject.component_name,
                        class: "table-scroll"
                      }, [_createElementVNode("table", null, [_createElementVNode("caption", null, _toDisplayString(subject.component_name) + " · resultados publicados", 1), _createElementVNode("thead", null, [_createElementVNode("tr", null, [
                        _createElementVNode("th", null, "Período"),
                        _createElementVNode("th", null, "Nota ou conceito"),
                        _createElementVNode("th", null, "Frequência"),
                        _createElementVNode("th", null, "Faltas"),
                        _createElementVNode("th", null, "Justificadas"),
                        _createElementVNode("th", null, "Situação")
                      ])]), _createElementVNode("tbody", null, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(subject.periods, (term) => {
                        return (_openBlock(), _createElementBlock("tr", { key: term.period_id }, [
                          _createElementVNode("th", { scope: "row" }, _toDisplayString(term.period_name), 1),
                          _createElementVNode("td", null, _toDisplayString(term.grade_display), 1),
                          _createElementVNode("td", null, _toDisplayString(term.attendance.percentage==null?'Não apurada':term.attendance.percentage.toLocaleString('pt-BR')+'%'), 1),
                          _createElementVNode("td", null, _toDisplayString(term.attendance.absent), 1),
                          _createElementVNode("td", null, _toDisplayString(term.attendance.justified_absence), 1),
                          _createElementVNode("td", null, _toDisplayString(term.result_label), 1)
                        ]))
                      }), 128))])])]))
                    }), 128)),
                    (state.bulletin.subjects.length)
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 1,
                          type: "button",
                          class: "btn btn-secondary",
                          onClick: $event => (readBulletin(true))
                        }, "Baixar boletim do componente em PDF", 8, ["onClick"]))
                      : _createCommentVNode("", true)
                  ], 64))
                : _createCommentVNode("", true)], 64))
            : _createCommentVNode("", true)]))
        : _createCommentVNode("", true),
      (state.selected && state.tab==='materials' && (!props.teacherPortal || props.allowMaterials!==false))
        ? (_openBlock(), _createElementBlock("section", {
            key: 4,
            class: "panel x-card"
          }, [_createElementVNode("h2", null, "Materiais da turma"), (state.selected)
            ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                _createElementVNode("h3", null, _toDisplayString(state.selected.class_name) + " · " + _toDisplayString(state.selected.component_name), 1),
                (can('diary.write') && state.selected.status==='open')
                  ? (_openBlock(), _createElementBlock("form", {
                      key: 0,
                      class: "x-form",
                      onSubmit: _withModifiers($event => (save(publishMaterial)), ["prevent"])
                    }, [
                      _createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Tipo de material"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.materialForm.kind) = $event) }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(['Atividade','Trabalho','Orientação','Aviso'], (k) => {
                        return (_openBlock(), _createElementBlock("option", { key: k }, _toDisplayString(k), 1))
                      }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.materialForm.kind]])]), _createElementVNode("label", null, [_createTextVNode("Destinatário"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.materialForm.enrollment_id) = $event) }, [_createElementVNode("option", { value: "" }, "Toda a turma"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList((state.selected.roster||[]).filter(x=>x.enrollment_status==='active'), (r) => {
                        return (_openBlock(), _createElementBlock("option", {
                          key: r.enrollment_id,
                          value: r.enrollment_id
                        }, _toDisplayString(r.name), 9, ["value"]))
                      }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.materialForm.enrollment_id]])])]),
                      _createElementVNode("label", null, [_createTextVNode("Título do material"), _withDirectives(_createElementVNode("input", {
                        required: "",
                        minlength: "2",
                        maxlength: "160",
                        "onUpdate:modelValue": $event => ((state.materialForm.title) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.materialForm.title]])]),
                      _createElementVNode("label", null, [_createTextVNode("Conteúdo para a família"), _withDirectives(_createElementVNode("textarea", {
                        required: "",
                        minlength: "2",
                        maxlength: "8000",
                        rows: "5",
                        "onUpdate:modelValue": $event => ((state.materialForm.body) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.materialForm.body]])]),
                      _createElementVNode("button", { class: "btn btn-primary" }, "Publicar material")
                    ], 40, ["onSubmit"]))
                  : _createCommentVNode("", true),
                _createElementVNode("h3", null, "Materiais publicados"),
                (!state.materials.length)
                  ? (_openBlock(), _createElementBlock("p", { key: 1 }, "Nenhum material publicado neste diário."))
                  : _createCommentVNode("", true),
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.materials, (item) => {
                  return (_openBlock(), _createElementBlock("article", {
                    key: item.id,
                    class: "family-line"
                  }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(item.title), 1), _createElementVNode("p", null, _toDisplayString(item.kind) + " · " + _toDisplayString(item.enrollment_id?(state.selected.roster||[]).find(r=>r.enrollment_id===item.enrollment_id)?.name||'Individual':'Toda a turma'), 1)]), _createElementVNode("button", {
                    class: "btn btn-secondary",
                    onClick: $event => (printMaterial(item.id))
                  }, "Baixar para imprimir", 8, ["onClick"])]))
                }), 128))
              ], 64))
            : _createCommentVNode("", true)]))
        : _createCommentVNode("", true),
      (state.tab==='setup' && can('diary.configure'))
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 5 }, [
            (!pilot)
              ? (_openBlock(), _createElementBlock("nav", {
                  key: 0,
                  class: "diary-subtabs",
                  "aria-label": "Configuração do Diário"
                }, [
                  _createElementVNode("button", {
                    "aria-pressed": state.setupSection==='new-diary',
                    onClick: $event => (state.setupSection='new-diary')
                  }, "Turmas e professores", 8, ["aria-pressed", "onClick"]),
                  _createElementVNode("button", {
                    "aria-pressed": state.setupSection==='setup',
                    onClick: $event => (state.setupSection='setup'),
                    "aria-label": "Períodos letivos"
                  }, [_createTextVNode("Períodos letivos"), selectedYear
                    ? (_openBlock(), _createElementBlock("span", { key: 0 }, " · " + _toDisplayString(selectedYear.name), 1))
                    : _createCommentVNode("", true)], 8, ["aria-pressed", "onClick"]),
                  _createElementVNode("button", {
                    "aria-pressed": state.setupSection==='components',
                    onClick: $event => (state.setupSection='components')
                  }, "Componentes", 8, ["aria-pressed", "onClick"]),
                  _createElementVNode("button", {
                    "aria-pressed": state.setupSection==='fields',
                    onClick: $event => (state.setupSection='fields')
                  }, "Campos de aula e planejamento", 8, ["aria-pressed", "onClick"])
                ]))
              : _createCommentVNode("", true),
            (show('setup'))
              ? (_openBlock(), _createElementBlock("section", {
                  key: 1,
                  class: "panel x-card"
                }, [_createElementVNode("h2", null, "Períodos letivos"), (!state.academicYears.length)
                  ? (_openBlock(), _createElementBlock("p", {
                      key: 0,
                      class: "alert info"
                    }, [_createTextVNode("Cadastre um ano letivo em "), _createElementVNode("a", { href: "#/academic" }, "Estrutura acadêmica"), _createTextVNode(" antes de criar períodos para o Diário.")]))
                  : _createCommentVNode("", true), _createElementVNode("div", { class: "diary-columns" }, [_createElementVNode("form", {
                  class: "x-form diary-compact-form",
                  onSubmit: _withModifiers($event => (save(createPeriod)), ["prevent"])
                }, [
                  _createElementVNode("label", { "data-workspace-filter": "" }, [_createTextVNode("Ano letivo"), _withDirectives(_createElementVNode("select", {
                    "onUpdate:modelValue": $event => ((state.periodForm.academic_year_id) = $event),
                    onChange: $event => {state.periodForm.class_group_id='';state.calendarIds=[]},
                    required: ""
                  }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.academicYears, (year) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: year.id,
                      value: year.id
                    }, _toDisplayString(year.name) + " · " + _toDisplayString(date(year.starts_on)) + " a " + _toDisplayString(date(year.ends_on)), 9, ["value"]))
                  }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.periodForm.academic_year_id]])]),
                  _createElementVNode("label", { "data-workspace-filter": "" }, [_createTextVNode("Calendário da turma"), _withDirectives(_createElementVNode("select", {
                    "onUpdate:modelValue": $event => ((state.periodForm.class_group_id) = $event),
                    onChange: loadCalendar
                  }, [_createElementVNode("option", { value: "" }, "Padrão do ano letivo"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.groups.filter(g=>g.academic_year_id===state.periodForm.academic_year_id), (g) => {
                    return (_openBlock(), _createElementBlock("option", {
                      value: g.id,
                      key: g.id
                    }, _toDisplayString(g.name), 9, ["value"]))
                  }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.periodForm.class_group_id]])]),
                  _createElementVNode("label", null, [_createTextVNode("Nome"), _withDirectives(_createElementVNode("input", {
                    "onUpdate:modelValue": $event => ((state.periodForm.name) = $event),
                    required: "",
                    maxlength: "80",
                    placeholder: "Ex.: 1º bimestre"
                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.periodForm.name]])]),
                  _createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Início"), _withDirectives(_createElementVNode("input", {
                    type: "date",
                    "onUpdate:modelValue": $event => ((state.periodForm.starts_on) = $event),
                    min: selectedYear?.starts_on,
                    max: selectedYear?.ends_on,
                    required: ""
                  }, null, 8, ["onUpdate:modelValue", "min", "max"]), [[_vModelText, state.periodForm.starts_on]])]), _createElementVNode("label", null, [_createTextVNode("Fim"), _withDirectives(_createElementVNode("input", {
                    type: "date",
                    "onUpdate:modelValue": $event => ((state.periodForm.ends_on) = $event),
                    min: state.periodForm.starts_on||selectedYear?.starts_on,
                    max: selectedYear?.ends_on,
                    required: ""
                  }, null, 8, ["onUpdate:modelValue", "min", "max"]), [[_vModelText, state.periodForm.ends_on]])])]),
                  _createElementVNode("label", null, [_createTextVNode("Ordem"), _withDirectives(_createElementVNode("input", {
                    type: "number",
                    min: "1",
                    max: "30",
                    "onUpdate:modelValue": $event => ((state.periodForm.order_index) = $event)
                  }, null, 8, ["onUpdate:modelValue"]), [[
                    _vModelText,
                    state.periodForm.order_index,
                    void 0,
                    { number: true }
                  ]])]),
                  _createElementVNode("button", {
                    class: "btn btn-primary",
                    disabled: !state.academicYears.length
                  }, "Criar período", 8, ["disabled"])
                ], 40, ["onSubmit"]), _createElementVNode("div", null, [_createElementVNode("h3", null, "Calendário de " + _toDisplayString(selectedYear?.name||'períodos'), 1), (state.periodForm.class_group_id)
                  ? (_openBlock(), _createElementBlock("fieldset", {
                      key: 0,
                      class: "diary-checks"
                    }, [_createElementVNode("legend", null, "Períodos desta turma"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(yearPeriods, (p) => {
                      return (_openBlock(), _createElementBlock("label", {
                        class: "x-check",
                        key: p.id
                      }, [_withDirectives(_createElementVNode("input", {
                        type: "checkbox",
                        value: p.id,
                        "onUpdate:modelValue": $event => ((state.calendarIds) = $event)
                      }, null, 8, ["value", "onUpdate:modelValue"]), [[_vModelCheckbox, state.calendarIds]]), _createTextVNode(_toDisplayString(p.name) + " · " + _toDisplayString(date(p.starts_on)) + " a " + _toDisplayString(date(p.ends_on)), 1)]))
                    }), 128)), _createElementVNode("button", {
                      class: "btn btn-secondary",
                      disabled: !state.calendarIds.length || state.busy,
                      onClick: saveCalendar
                    }, "Aplicar calendário à turma", 8, ["disabled", "onClick"])]))
                  : (_openBlock(), _createElementBlock("div", {
                      key: 1,
                      class: "x-list"
                    }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(yearPeriods, (p) => {
                      return (_openBlock(), _createElementBlock("div", {
                        key: p.id,
                        class: "x-record"
                      }, [_createElementVNode("strong", null, [_createTextVNode(_toDisplayString(p.name), 1), (p.class_calendar_only)
                        ? (_openBlock(), _createElementBlock("small", { key: 0 }, " · Específico de turma"))
                        : _createCommentVNode("", true)]), _createElementVNode("span", null, _toDisplayString(date(p.starts_on)) + " a " + _toDisplayString(date(p.ends_on)), 1)]))
                    }), 128))])), (!yearPeriods.length)
                  ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Nenhum período cadastrado neste ano."))
                  : _createCommentVNode("", true)])])]))
              : _createCommentVNode("", true),
            (show('components'))
              ? (_openBlock(), _createElementBlock("section", {
                  key: 2,
                  class: "panel x-card"
                }, [_createElementVNode("h2", {
                  id: "diary-component-heading",
                  tabindex: "-1"
                }, "Componentes curriculares"), _createElementVNode("div", { class: "diary-columns" }, [_createElementVNode("form", {
                  class: "x-form",
                  onSubmit: _withModifiers($event => (save(createComponent)), ["prevent"])
                }, [
                  _createElementVNode("label", null, [_createTextVNode("Nome"), _withDirectives(_createElementVNode("input", {
                    "onUpdate:modelValue": $event => ((state.componentForm.name) = $event),
                    required: "",
                    maxlength: "120",
                    placeholder: "Ex.: Língua Portuguesa"
                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.componentForm.name]])]),
                  _createElementVNode("label", null, [_createTextVNode("Código"), _withDirectives(_createElementVNode("input", {
                    "onUpdate:modelValue": $event => ((state.componentForm.code) = $event),
                    maxlength: "40"
                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.componentForm.code]])]),
                  _createElementVNode("label", null, [_createTextVNode("Carga horária"), _withDirectives(_createElementVNode("input", {
                    type: "number",
                    min: "0",
                    "onUpdate:modelValue": $event => ((state.componentForm.workload_hours) = $event)
                  }, null, 8, ["onUpdate:modelValue"]), [[
                    _vModelText,
                    state.componentForm.workload_hours,
                    void 0,
                    { number: true }
                  ]])]),
                  _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", { class: "btn btn-primary" }, _toDisplayString(state.componentEditing?'Salvar alterações':'Criar componente'), 1), (state.componentEditing)
                    ? (_openBlock(), _createElementBlock("button", {
                        key: 0,
                        type: "button",
                        class: "btn btn-secondary",
                        onClick: $event => {resetComponent();discardDraft()}
                      }, "Cancelar edição", 8, ["onClick"]))
                    : _createCommentVNode("", true)])
                ], 40, ["onSubmit"]), _createElementVNode("div", null, [_createElementVNode("label", { "data-workspace-filter": "" }, [_createTextVNode("Pesquisar componente"), _withDirectives(_createElementVNode("input", {
                  type: "search",
                  placeholder: "Nome ou código",
                  "onUpdate:modelValue": $event => ((state.componentQuery) = $event)
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.componentQuery]])]), (!matchingComponents.length)
                  ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Nenhum componente encontrado."))
                  : _createCommentVNode("", true), _createElementVNode("div", { class: "x-list" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(matchingComponents, (c) => {
                  return (_openBlock(), _createElementBlock("div", {
                    key: c.id,
                    class: "x-record"
                  }, [_createElementVNode("strong", null, _toDisplayString(c.name), 1), _createElementVNode("span", null, _toDisplayString(c.code||'Sem código') + " · " + _toDisplayString(c.workload_hours||0) + "h · " + _toDisplayString(c.active?'Ativo':'Inativo'), 1), (c.active)
                    ? (_openBlock(), _createElementBlock("div", {
                        key: 0,
                        class: "actions"
                      }, [_createElementVNode("button", {
                        class: "btn btn-secondary",
                        "aria-label": 'Editar '+c.name,
                        onClick: $event => (editComponent(c))
                      }, "Editar", 8, ["aria-label", "onClick"]), _createElementVNode("button", {
                        class: "btn btn-secondary",
                        "aria-label": 'Retirar '+c.name,
                        onClick: $event => (removeComponent(c))
                      }, "Retirar", 8, ["aria-label", "onClick"])]))
                    : _createCommentVNode("", true)]))
                }), 128))])])])]))
              : _createCommentVNode("", true),
            (pilot ? show('components') : show('fields'))
              ? (_openBlock(), _createElementBlock("section", {
                  key: 3,
                  class: "panel x-card diary-fields"
                }, [_createElementVNode("h2", null, "Composição de aulas e planejamentos"), _createElementVNode("p", null, "Edite os nomes e a ordem dos campos usados pelos professores desta escola. Retirar um campo preserva os valores já registrados."), _createElementVNode("div", { class: "diary-columns diary-field-columns" }, [_createElementVNode("div", null, [_createElementVNode("form", {
                  class: "x-form",
                  onSubmit: _withModifiers(addField, ["prevent"])
                }, [_createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Ficha"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.newFieldScope) = $event) }, [_createElementVNode("option", { value: "lesson" }, "Aula"), _createElementVNode("option", { value: "plan" }, "Planejamento")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.newFieldScope]])]), _createElementVNode("label", null, [_createTextVNode("Nome do novo campo"), _withDirectives(_createElementVNode("input", {
                  "onUpdate:modelValue": $event => ((state.newFieldLabel) = $event),
                  required: "",
                  minlength: "2",
                  maxlength: "100"
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.newFieldLabel]])])]), _createElementVNode("button", {
                  class: "btn btn-secondary",
                  disabled: state.configFields.length>=40
                }, "Adicionar campo", 8, ["disabled"])], 40, ["onSubmit"]), (restorableFields.length)
                  ? (_openBlock(), _createElementBlock("form", {
                      key: 0,
                      class: "x-form",
                      onSubmit: _withModifiers(restoreField, ["prevent"])
                    }, [_createElementVNode("label", null, [_createTextVNode("Restaurar campo padrão"), _withDirectives(_createElementVNode("select", {
                      "onUpdate:modelValue": $event => ((state.restoreFieldId) = $event),
                      required: ""
                    }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(restorableFields, (id) => {
                      return (_openBlock(), _createElementBlock("option", {
                        key: id,
                        value: id
                      }, _toDisplayString(id.startsWith('standard-plan-')?'Planejamento':'Aula') + " · " + _toDisplayString(state.fields.standard_labels[id]), 9, ["value"]))
                    }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.restoreFieldId]])]), _createElementVNode("button", { class: "btn btn-secondary" }, "Restaurar campo")], 40, ["onSubmit"]))
                  : _createCommentVNode("", true)]), _createElementVNode("form", {
                  class: "x-form",
                  onSubmit: _withModifiers($event => (save(saveFields)), ["prevent"])
                }, [_createElementVNode("div", { class: "actions" }, [_createElementVNode("button", {
                  class: "btn btn-primary",
                  disabled: !compositionDirty
                }, "Salvar composição", 8, ["disabled"]), compositionDirty
                  ? (_openBlock(), _createElementBlock("button", {
                      key: 0,
                      type: "button",
                      class: "btn btn-secondary",
                      onClick: $event => {setComposition(state.fields);discardDraft()}
                    }, "Descartar alterações na composição", 8, ["onClick"]))
                  : _createCommentVNode("", true)]), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.configFields, (field, index) => {
                  return (_openBlock(), _createElementBlock("div", {
                    key: field.id,
                    class: "x-record"
                  }, [_createElementVNode("label", null, [_createTextVNode(_toDisplayString(field.scope==='lesson'?'Aula':'Planejamento') + " · campo " + _toDisplayString(index+1), 1), _withDirectives(_createElementVNode("input", {
                    "onUpdate:modelValue": $event => ((field.label) = $event),
                    required: "",
                    minlength: "2",
                    maxlength: "100"
                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, field.label]])]), _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", {
                    type: "button",
                    class: "btn btn-secondary",
                    onClick: $event => (moveField(index,-1)),
                    disabled: index===0,
                    "aria-label": 'Mover '+field.label+' para cima'
                  }, "Subir", 8, ["onClick", "disabled", "aria-label"]), _createElementVNode("button", {
                    type: "button",
                    class: "btn btn-secondary",
                    onClick: $event => (moveField(index,1)),
                    disabled: index===state.configFields.length-1,
                    "aria-label": 'Mover '+field.label+' para baixo'
                  }, "Descer", 8, ["onClick", "disabled", "aria-label"]), _createElementVNode("button", {
                    type: "button",
                    class: "btn btn-secondary",
                    onClick: $event => (state.configFields.splice(index,1)),
                    "aria-label": 'Retirar campo '+field.label
                  }, "Retirar campo", 8, ["onClick", "aria-label"])])]))
                }), 128))], 40, ["onSubmit"])])]))
              : _createCommentVNode("", true),
            (pilot && props.catalogEnabled && state.page==='catalog')
              ? (_openBlock(), _createElementBlock("section", {
                  key: 4,
                  class: "panel x-card"
                }, [
                  _createElementVNode("h2", null, "Catálogo e vigência"),
                  _createElementVNode("form", {
                    class: "x-form",
                    onSubmit: _withModifiers($event => (save(suggest)), ["prevent"])
                  }, [
                    _createElementVNode("label", null, [_createTextVNode("Nome sugerido"), _withDirectives(_createElementVNode("input", {
                      required: "",
                      minlength: "2",
                      maxlength: "120",
                      list: "curriculum-suggestions",
                      "onUpdate:modelValue": $event => ((catalog.name) = $event)
                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, catalog.name]])]),
                    _createElementVNode("datalist", { id: "curriculum-suggestions" }, [_createElementVNode("option", { value: "Projeto de Leitura" }), _createElementVNode("option", { value: "Oficina de Artes" })]),
                    _createElementVNode("label", null, [_createTextVNode("Código interno"), _withDirectives(_createElementVNode("input", {
                      "onUpdate:modelValue": $event => ((catalog.code) = $event),
                      maxlength: "40"
                    }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, catalog.code]])]),
                    _createElementVNode("label", null, [_createTextVNode("Carga horária planejada"), _withDirectives(_createElementVNode("input", {
                      "onUpdate:modelValue": $event => ((catalog.hours) = $event),
                      type: "number",
                      min: "0",
                      max: "10000"
                    }, null, 8, ["onUpdate:modelValue"]), [[
                      _vModelText,
                      catalog.hours,
                      void 0,
                      { number: true }
                    ]])]),
                    _createElementVNode("button", { class: "btn btn-primary" }, "Guardar sugestão")
                  ], 40, ["onSubmit"]),
                  _createElementVNode("label", null, [_createTextVNode("Componente para conferência"), _withDirectives(_createElementVNode("select", {
                    "onUpdate:modelValue": $event => ((catalog.target) = $event),
                    onChange: catalogImpact
                  }, [_createElementVNode("option", { value: "" }, "Selecione"), _createElementVNode("optgroup", { label: "Em rascunho" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(catalog.drafts, (c) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: c.id,
                      value: c.id
                    }, _toDisplayString(c.name), 9, ["value"]))
                  }), 128))]), _createElementVNode("optgroup", { label: "Cadastrados" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.components, (c) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: c.id,
                      value: c.id
                    }, _toDisplayString(c.name), 9, ["value"]))
                  }), 128))])], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, catalog.target]])]),
                  (catalog.impact)
                    ? (_openBlock(), _createElementBlock("div", {
                        key: 0,
                        class: "x-form"
                      }, [(catalog.impact.effective_on)
                        ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Desativado em " + _toDisplayString(date(catalog.impact.effective_on)) + ".", 1))
                        : (catalog.impact.catalog_status==='draft')
                          ? (_openBlock(), _createElementBlock("p", { key: 1 }, "Rascunho aguardando decisão."))
                          : (_openBlock(), _createElementBlock("p", { key: 2 }, "A desativação vale a partir da data de registro e preserva o histórico.")), (catalog.impact.references.length)
                        ? (_openBlock(), _createElementBlock("ul", { key: 3 }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(catalog.impact.references, (dep) => {
                            return (_openBlock(), _createElementBlock("li", { key: dep.key }, _toDisplayString(dep.label) + " · " + _toDisplayString(dep.count), 1))
                          }), 128))]))
                        : (_openBlock(), _createElementBlock("p", { key: 4 }, "Sem vínculos registrados.")), (!catalog.impact.effective_on)
                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 5 }, [_createElementVNode("label", null, [_createTextVNode("Justificativa da decisão"), _withDirectives(_createElementVNode("textarea", {
                            "onUpdate:modelValue": $event => ((catalog.reason) = $event),
                            minlength: "3",
                            maxlength: "1000"
                          }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, catalog.reason]])]), _createElementVNode("div", { class: "actions" }, [(catalog.impact.catalog_status==='draft')
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 0,
                                class: "btn btn-primary",
                                disabled: catalog.reason.trim().length<3,
                                onClick: $event => (save(()=>decide('publish')))
                              }, "Publicar componente", 8, ["disabled", "onClick"]))
                            : _createCommentVNode("", true), (catalog.impact.discard_allowed)
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 1,
                                class: "btn btn-secondary",
                                disabled: catalog.reason.trim().length<3,
                                onClick: $event => (save(()=>decide('discard')))
                              }, "Descartar rascunho", 8, ["disabled", "onClick"]))
                            : _createCommentVNode("", true), (catalog.impact.catalog_status==='available')
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 2,
                                class: "btn btn-secondary",
                                disabled: catalog.reason.trim().length<3,
                                onClick: $event => (save(()=>decide('retire')))
                              }, "Desativar componente", 8, ["disabled", "onClick"]))
                            : _createCommentVNode("", true)])], 64))
                        : _createCommentVNode("", true)]))
                    : _createCommentVNode("", true)
                ]))
              : _createCommentVNode("", true),
            (show('new-diary'))
              ? (_openBlock(), _createElementBlock("section", {
                  key: 5,
                  class: "panel x-card"
                }, [_createElementVNode("h2", {
                  id: "diary-assignment-heading",
                  tabindex: "-1"
                }, "Abrir diário ou vincular professor"), _createElementVNode("p", null, "Selecione a turma e o componente para abrir um diário ou atualizar a atribuição docente."), _createElementVNode("form", {
                  class: "x-form",
                  onSubmit: _withModifiers($event => (save(createDiary)), ["prevent"])
                }, [
                  _createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Turma"), _withDirectives(_createElementVNode("select", {
                    "onUpdate:modelValue": $event => ((state.diaryForm.class_group_id) = $event),
                    onChange: syncDiaryAssignment,
                    required: ""
                  }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(groupsForYear, (g) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: g.id,
                      value: g.id
                    }, _toDisplayString(g.name) + " · " + _toDisplayString(state.academicYears.find(y=>y.id===g.academic_year_id)?.name), 9, ["value"]))
                  }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.diaryForm.class_group_id]])]), _createElementVNode("label", null, [_createTextVNode("Componente"), _withDirectives(_createElementVNode("select", {
                    "onUpdate:modelValue": $event => ((state.diaryForm.component_id) = $event),
                    onChange: syncDiaryAssignment,
                    required: ""
                  }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.components.filter(row=>row.active), (c) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: c.id,
                      value: c.id
                    }, _toDisplayString(c.name), 9, ["value"]))
                  }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.diaryForm.component_id]])]), _createElementVNode("label", null, [_createTextVNode("Atribuição docente"), _withDirectives(_createElementVNode("select", {
                    "onUpdate:modelValue": $event => ((state.diaryForm.teacher_assignment_id) = $event),
                    onChange: $event => (state.teacherPersonId=''),
                    disabled: !state.diaryForm.component_id || !can('staff.assignments.read')
                  }, [_createElementVNode("option", { value: "" }, "Sem atribuição definida"), (existingDiary?.teacher_assignment_id && !matchingAssignments.some(a=>a.id===existingDiary.teacher_assignment_id))
                    ? (_openBlock(), _createElementBlock("option", {
                        key: 0,
                        value: existingDiary.teacher_assignment_id,
                        disabled: ""
                      }, _toDisplayString(existingDiary.teacher_name) + " · Atribuição anterior", 9, ["value"]))
                    : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(matchingAssignments, (a) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: a.id,
                      value: a.id
                    }, _toDisplayString(a.teacher_name) + " · " + _toDisplayString(a.subject_name||'Turma'), 9, ["value"]))
                  }), 128))], 40, ["onUpdate:modelValue", "onChange", "disabled"]), [[_vModelSelect, state.diaryForm.teacher_assignment_id]])])]),
                  (can('staff.assignments.write') && can('people.read') && state.diaryForm.class_group_id && state.diaryForm.component_id && (!existingDiary || existingDiary.status==='open'))
                    ? (_openBlock(), _createElementBlock("fieldset", {
                        key: 0,
                        class: "diary-assign"
                      }, [
                        _createElementVNode("legend", null, "Vincular professor do cadastro"),
                        _createElementVNode("label", null, [_createTextVNode("Buscar professor por nome ou registro"), _withDirectives(_createElementVNode("input", {
                          type: "search",
                          "onUpdate:modelValue": $event => ((state.teacherSearch) = $event),
                          onInput: resetTeacherSearch,
                          onKeydown: _withKeys(_withModifiers(searchTeachers, ["prevent"]), ["enter"]),
                          maxlength: "160"
                        }, null, 40, ["onUpdate:modelValue", "onInput", "onKeydown"]), [[_vModelText, state.teacherSearch]])]),
                        _createElementVNode("button", {
                          class: "btn btn-secondary",
                          type: "button",
                          onClick: searchTeachers,
                          disabled: state.teacherSearch.trim().length<2 || state.busy
                        }, "Pesquisar professores", 8, ["onClick", "disabled"]),
                        (state.teacherResults.length)
                          ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Professor cadastrado"), _withDirectives(_createElementVNode("select", {
                              "onUpdate:modelValue": $event => ((state.teacherPersonId) = $event),
                              onChange: $event => (state.diaryForm.teacher_assignment_id='')
                            }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.teacherResults, (t) => {
                              return (_openBlock(), _createElementBlock("option", {
                                key: t.person.id,
                                value: t.person.id
                              }, _toDisplayString(t.person.name) + _toDisplayString(t.registration_number?' · '+t.registration_number:''), 9, ["value"]))
                            }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.teacherPersonId]])]))
                          : (state.teacherSearched)
                            ? (_openBlock(), _createElementBlock("p", {
                                key: 1,
                                role: "status"
                              }, "Nenhum professor ativo encontrado para esta busca."))
                            : _createCommentVNode("", true)
                      ]))
                    : _createCommentVNode("", true),
                  (!groupsForYear.length || !state.components.some(c=>c.active))
                    ? (_openBlock(), _createElementBlock("p", {
                        key: 1,
                        class: "alert info"
                      }, [_createTextVNode("Antes de abrir o diário, cadastre uma turma em "), _createElementVNode("a", { href: "#/academic" }, "Estrutura acadêmica"), _createTextVNode(" e cadastre a disciplina em Componentes.")]))
                    : _createCommentVNode("", true),
                  existingDiary
                    ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Diário " + _toDisplayString(label(existingDiary.status)) + " · " + _toDisplayString(existingDiary.teacher_name||'Professor não definido') + ".", 1))
                    : (_openBlock(), _createElementBlock("label", { key: 3 }, [_createTextVNode("Observações"), _withDirectives(_createElementVNode("textarea", {
                        "onUpdate:modelValue": $event => ((state.diaryForm.notes) = $event),
                        rows: "2",
                        maxlength: "4000"
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.diaryForm.notes]])])),
                  _createElementVNode("button", {
                    class: "btn btn-primary",
                    disabled: !groupsForYear.length || !state.components.some(c=>c.active) || (existingDiary && (existingDiary.status!=='open' || !can('staff.assignments.write') || (!state.teacherPersonId && state.diaryForm.teacher_assignment_id===(existingDiary.teacher_assignment_id||''))))
                  }, _toDisplayString(existingDiary?'Salvar vínculo docente':'Abrir diário'), 9, ["disabled"])
                ], 40, ["onSubmit"])]))
              : _createCommentVNode("", true)
          ], 64))
        : _createCommentVNode("", true),
      (state.tab==='dashboard')
        ? (_openBlock(), _createElementBlock("section", {
            key: 6,
            class: "panel x-card"
          }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("div", null, [_createElementVNode("h2", null, "Pendências do Diário"), _createElementVNode("p", null, "Chamadas, resultados, consolidações e revisão de ocorrências.")])]), _createElementVNode("div", { class: "stats-grid" }, [
            _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Diários"), _createElementVNode("strong", null, _toDisplayString(dashboard.totals.diaries||0), 1)]),
            _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Chamadas"), _createElementVNode("strong", null, _toDisplayString(dashboard.totals.lessons_without_complete_attendance||0), 1)]),
            _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Resultados"), _createElementVNode("strong", null, _toDisplayString(dashboard.totals.assessment_results_pending||0), 1)]),
            _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Consolidações"), _createElementVNode("strong", null, _toDisplayString(dashboard.totals.consolidation_results_pending||0), 1)]),
            _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Ocorrências a revisar"), _createElementVNode("strong", null, _toDisplayString(dashboard.totals.occurrences_pending_review||0), 1)])
          ]), _createElementVNode("div", { class: "x-list" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(dashboard.items, (d) => {
            return (_openBlock(), _createElementBlock("button", {
              key: d.id,
              class: "x-record",
              onClick: $event => {pilot ? go('diaries') : state.tab='diaries';selectDiary(d)}
            }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(d.class_name) + " · " + _toDisplayString(d.component_name), 1), _createElementVNode("span", null, _toDisplayString(d.year_name) + " · " + _toDisplayString(label(d.status)), 1)]), _createElementVNode("span", null, "Chamada: " + _toDisplayString(d.pending.lessons_without_complete_attendance) + " · Avaliação: " + _toDisplayString(d.pending.assessment_results_pending) + " · Consolidação: " + _toDisplayString(d.pending.consolidation_results_pending) + " · Ocorrências: " + _toDisplayString(d.pending.occurrences_pending_review), 1)], 8, ["onClick"]))
          }), 128))])]))
        : _createCommentVNode("", true),
      (!state.selected && !['dashboard','setup'].includes(state.tab))
        ? (_openBlock(), _createElementBlock("section", {
            key: 7,
            class: "panel x-card"
          }, [
            _createElementVNode("div", { class: "x-heading" }, [_createElementVNode("div", null, [_createElementVNode("h2", null, "Diários disponíveis"), _createElementVNode("p", null, "Selecione a turma para continuar.")])]),
            (!state.diaries.length)
              ? (_openBlock(), _createElementBlock("div", {
                  key: 0,
                  class: "empty"
                }, [_createElementVNode("p", null, "Nenhum diário disponível para esta escola."), _createElementVNode("p", null, [_createTextVNode("Se você tiver permissão de configuração, crie períodos e componentes na aba "), _createElementVNode("strong", null, "Configuração"), _createTextVNode(". Para o Professor, a Coordenação deve vincular sua atribuição docente ao diário da turma e do componente.")]), (can('diary.configure'))
                  ? (_openBlock(), _createElementBlock("button", {
                      key: 0,
                      class: "btn btn-secondary",
                      onClick: $event => (pilot ? go('setup') : state.tab='setup')
                    }, "Abrir configuração", 8, ["onClick"]))
                  : _createCommentVNode("", true)]))
              : _createCommentVNode("", true),
            (state.diaries.length)
              ? (_openBlock(), _createElementBlock("div", {
                  key: 1,
                  class: "filter-bar review-toolbar",
                  "data-workspace-filter": ""
                }, [_createElementVNode("label", { class: "search-field" }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true"
                }, [_createElementVNode("use", { href: "/ui-icons.svg#search" })])), _withDirectives(_createElementVNode("input", {
                  type: "search",
                  "onUpdate:modelValue": $event => ((state.diaryFilter) = $event),
                  "aria-label": "Filtrar diários por ano, turma, componente ou professor",
                  placeholder: "Ano, turma, componente ou professor…"
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.diaryFilter]])]), _createElementVNode("small", { role: "status" }, _toDisplayString(filteredDiaries.length) + " " + _toDisplayString(filteredDiaries.length===1?'diário':'diários'), 1)]))
              : _createCommentVNode("", true),
            (state.diaries.length && !filteredDiaries.length)
              ? (_openBlock(), _createElementBlock("p", { key: 2 }, "Nenhum diário corresponde ao filtro."))
              : _createCommentVNode("", true),
            _createElementVNode("div", { class: "x-list" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(filteredDiaries, (d) => {
              return (_openBlock(), _createElementBlock("button", {
                key: d.id,
                class: "x-record",
                onClick: $event => (selectDiary(d))
              }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(d.class_name) + " · " + _toDisplayString(d.component_name), 1), _createElementVNode("span", null, _toDisplayString(d.year_name) + " · " + _toDisplayString(d.teacher_name||'Professor não definido'), 1)]), _createElementVNode("span", { class: "badge" }, _toDisplayString(label(d.status)), 1), _createElementVNode("span", { class: "diary-open" }, "Abrir")], 8, ["onClick"]))
            }), 128))])
          ]))
        : _createCommentVNode("", true),
      (state.tab==='diaries')
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 8 }, [(state.selected)
            ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                (show('diaries','review'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 0,
                      class: "panel x-card"
                    }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("div", null, [_createElementVNode("p", { class: "eyebrow" }, _toDisplayString(state.selected.year_name) + " · " + _toDisplayString(state.selected.class_name), 1), _createElementVNode("h2", null, _toDisplayString(state.selected.component_name), 1), _createElementVNode("p", null, [_createTextVNode(_toDisplayString(state.selected.teacher_name||'Professor não definido') + " · ", 1), _createElementVNode("span", { class: "badge" }, _toDisplayString(label(state.selected.status)), 1)])]), _createElementVNode("div", { class: "actions" }, [(can('diary.configure') && can('staff.assignments.write') && state.selected.status==='open')
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          class: "btn btn-secondary",
                          onClick: $event => (configureTeacher(state.selected))
                        }, "Vincular professor", 8, ["onClick"]))
                      : _createCommentVNode("", true), (can('diary.reports'))
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 1,
                          class: "btn btn-secondary",
                          onClick: report
                        }, "Baixar PDF", 8, ["onClick"]))
                      : _createCommentVNode("", true)])]), (state.summary)
                      ? (_openBlock(), _createElementBlock("div", {
                          key: 0,
                          class: "stats-grid"
                        }, [
                          _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Registros de aula"), _createElementVNode("strong", null, _toDisplayString(state.summary.lessons), 1), _createElementVNode("small", null, _toDisplayString(state.summary.lesson_count) + " aula(s)", 1)]),
                          _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Alunos"), _createElementVNode("strong", null, _toDisplayString(state.summary.roster), 1), _createElementVNode("small", null, "matrículas ativas/suspensas")]),
                          _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Faltas"), _createElementVNode("strong", null, _toDisplayString(state.summary.absences), 1), _createElementVNode("small", null, "não justificadas")]),
                          _createElementVNode("div", { class: "stat-card" }, [_createElementVNode("span", null, "Faltas justificadas"), _createElementVNode("strong", null, _toDisplayString(state.summary.justified_absences), 1), _createElementVNode("small", null, "registros atuais")])
                        ]))
                      : _createCommentVNode("", true)]))
                  : _createCommentVNode("", true),
                (show('reports') && can('diary.reports'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 1,
                      class: "panel x-card"
                    }, [_createElementVNode("h2", null, "Relatórios oficiais"), _createElementVNode("div", { class: "x-grid" }, [
                      _createElementVNode("label", null, [_createTextVNode("Relatório"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.reportType) = $event) }, [
                        _createElementVNode("option", { value: "class_diary" }, "Diário da turma/componente"),
                        _createElementVNode("option", { value: "lessons" }, "Registro de aulas"),
                        _createElementVNode("option", { value: "attendance" }, "Mapa de frequência por aula"),
                        _createElementVNode("option", { value: "pedagogical_register" }, "Registro pedagógico"),
                        _createElementVNode("option", { value: "assessments" }, "Mapa de avaliações/notas/conceitos"),
                        _createElementVNode("option", { value: "opinions" }, "Pareceres descritivos"),
                        _createElementVNode("option", { value: "occurrences" }, "Ocorrências pedagógicas"),
                        _createElementVNode("option", { value: "communications" }, "Comunicações à família"),
                        _createElementVNode("option", { value: "student_record" }, "Ficha individual"),
                        _createElementVNode("option", { value: "period_consolidation" }, "Consolidação por período"),
                        _createElementVNode("option", { value: "closure" }, "Relatório de fechamento"),
                        _createElementVNode("option", { value: "pending" }, "Relatório de pendências"),
                        _createElementVNode("option", { value: "revision_history" }, "Histórico de retificações"),
                        _createElementVNode("option", { value: "audit_validation" }, "Auditoria e validação")
                      ], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.reportType]])]),
                      (['period_consolidation','class_diary','attendance','pedagogical_register','assessments','opinions','occurrences','communications','student_record'].includes(state.reportType))
                        ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Período"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.reportPeriod) = $event) }, [_createElementVNode("option", { value: "" }, "Todos"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                            return (_openBlock(), _createElementBlock("option", {
                              key: p.id,
                              value: p.id
                            }, _toDisplayString(p.name), 9, ["value"]))
                          }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.reportPeriod]])]))
                        : _createCommentVNode("", true),
                      (['attendance','pedagogical_register'].includes(state.reportType))
                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [_createElementVNode("label", null, [_createTextVNode("De"), _withDirectives(_createElementVNode("input", {
                            type: "date",
                            "onUpdate:modelValue": $event => ((state.reportFrom) = $event)
                          }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.reportFrom]])]), _createElementVNode("label", null, [_createTextVNode("Até"), _withDirectives(_createElementVNode("input", {
                            type: "date",
                            "onUpdate:modelValue": $event => ((state.reportTo) = $event)
                          }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.reportTo]])])], 64))
                        : _createCommentVNode("", true),
                      (state.reportType==='student_record')
                        ? (_openBlock(), _createElementBlock("label", { key: 2 }, [_createTextVNode("Aluno"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.reportEnrollment) = $event) }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.selected.roster||[], (r) => {
                            return (_openBlock(), _createElementBlock("option", {
                              key: r.enrollment_id,
                              value: r.enrollment_id
                            }, _toDisplayString(r.name) + " · " + _toDisplayString(r.number), 9, ["value"]))
                          }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.reportEnrollment]])]))
                        : _createCommentVNode("", true)
                    ]), _createElementVNode("button", {
                      class: "btn btn-primary",
                      onClick: report,
                      disabled: (state.reportType==='period_consolidation'&&!state.reportPeriod)||(state.reportType==='student_record'&&!state.reportEnrollment)
                    }, "Baixar PDF", 8, ["onClick", "disabled"])]))
                  : _createCommentVNode("", true),
                (show('diaries') && state.selected.status==='open' && can('diary.write'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 2,
                      class: "panel x-card"
                    }, [_createElementVNode("h2", {
                      id: "diary-lesson-heading",
                      tabindex: "-1"
                    }, _toDisplayString(state.lessonEditing?'Editar aula':'Registrar aula'), 1), _createElementVNode("form", {
                      class: "x-form",
                      onSubmit: _withModifiers($event => (save(createLesson)), ["prevent"])
                    }, [
                      _createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Data"), _withDirectives(_createElementVNode("input", {
                        type: "date",
                        "onUpdate:modelValue": $event => ((state.lessonForm.lesson_date) = $event),
                        required: ""
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.lessonForm.lesson_date]])]), _createElementVNode("label", null, [_createTextVNode("Quantidade de aulas"), _withDirectives(_createElementVNode("input", {
                        type: "number",
                        min: "1",
                        max: "20",
                        "onUpdate:modelValue": $event => ((state.lessonForm.lesson_count) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[
                        _vModelText,
                        state.lessonForm.lesson_count,
                        void 0,
                        { number: true }
                      ]])]), _createElementVNode("label", null, [_createTextVNode("Período"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.lessonForm.academic_period_id) = $event) }, [_createElementVNode("option", { value: "" }, "Sem período"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                        return (_openBlock(), _createElementBlock("option", {
                          key: p.id,
                          value: p.id
                        }, _toDisplayString(p.name), 9, ["value"]))
                      }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.lessonForm.academic_period_id]])])]),
                      _createElementVNode("label", null, [_createTextVNode("Conteúdo ministrado"), _withDirectives(_createElementVNode("textarea", {
                        "onUpdate:modelValue": $event => ((state.lessonForm.content) = $event),
                        required: "",
                        minlength: "2",
                        maxlength: "12000",
                        rows: "3"
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.lessonForm.content]])]),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.fields.fields.filter(f=>f.scope==='lesson'), (field) => {
                        return (_openBlock(), _createElementBlock("label", { key: field.id }, [_createTextVNode(_toDisplayString(field.label) + " ", 1), (state.fields.standard_columns[field.id])
                          ? _withDirectives((_openBlock(), _createElementBlock("textarea", {
                              key: 0,
                              "onUpdate:modelValue": $event => ((state.lessonForm[state.fields.standard_columns[field.id]]) = $event),
                              maxlength: state.fields.standard_columns[field.id]==='homework'?4000:6000,
                              rows: "2"
                            }, null, 8, ["onUpdate:modelValue", "maxlength"])), [[_vModelText, state.lessonForm[state.fields.standard_columns[field.id]]]])
                          : _withDirectives((_openBlock(), _createElementBlock("textarea", {
                              key: 1,
                              "onUpdate:modelValue": $event => ((state.lessonValues[field.id]) = $event),
                              maxlength: "4000",
                              rows: "2"
                            }, null, 8, ["onUpdate:modelValue"])), [[_vModelText, state.lessonValues[field.id]]])]))
                      }), 128)),
                      _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", { class: "btn btn-primary" }, _toDisplayString(state.lessonEditing?'Salvar alterações da aula':'Registrar aula'), 1), (state.lessonEditing)
                        ? (_openBlock(), _createElementBlock("button", {
                            key: 0,
                            type: "button",
                            class: "btn btn-secondary",
                            onClick: resetLesson
                          }, "Cancelar edição", 8, ["onClick"]))
                        : _createCommentVNode("", true), (state.lessonEditing)
                        ? (_openBlock(), _createElementBlock("button", {
                            key: 1,
                            type: "button",
                            class: "btn btn-secondary",
                            onClick: removeLesson
                          }, "Remover aula", 8, ["onClick"]))
                        : _createCommentVNode("", true)])
                    ], 40, ["onSubmit"])]))
                  : _createCommentVNode("", true),
                (show('diaries','attendance'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 3,
                      class: "panel x-card"
                    }, [
                      _createElementVNode("h2", {
                        id: "diary-lessons-heading",
                        tabindex: "-1"
                      }, "Aulas registradas"),
                      pilot
                        ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Filtrar aulas por período"), _createElementVNode("select", {
                            value: state.lessonPeriod,
                            onChange: filterPeriod
                          }, [_createElementVNode("option", { value: "" }, "Todos"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                            return (_openBlock(), _createElementBlock("option", {
                              key: p.id,
                              value: p.id
                            }, _toDisplayString(p.name), 9, ["value"]))
                          }), 128))], 40, ["value", "onChange"])]))
                        : _createCommentVNode("", true),
                      (!lessons.length)
                        ? (_openBlock(), _createElementBlock("p", {
                            key: 1,
                            class: "empty"
                          }, "Nenhuma aula registrada" + _toDisplayString(state.lessonPeriod?' neste período':'') + ".", 1))
                        : _createCommentVNode("", true),
                      _createElementVNode("div", { class: "x-list" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(lessons, (lesson) => {
                        return (_openBlock(), _createElementBlock("article", {
                          key: lesson.id,
                          class: "x-record diary-lesson"
                        }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(date(lesson.lesson_date)) + " · " + _toDisplayString(lesson.lesson_count) + " aula(s)", 1), _createElementVNode("p", null, _toDisplayString(lesson.content), 1), (storedFields(lesson).length)
                          ? (_openBlock(), _createElementBlock("dl", { key: 0 }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(storedFields(lesson), (field) => {
                              return (_openBlock(), _createElementBlock(_Fragment, { key: field.id }, [_createElementVNode("dt", null, _toDisplayString(field.label), 1), _createElementVNode("dd", null, _toDisplayString(field.value), 1)], 64))
                            }), 128))]))
                          : _createCommentVNode("", true)]), _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", {
                          class: "btn btn-secondary",
                          onClick: $event => (openAttendance(lesson)),
                          "aria-label": 'Abrir chamada de '+date(lesson.lesson_date)
                        }, "Abrir chamada", 8, ["onClick", "aria-label"]), (state.selected.status==='open' && can('diary.write'))
                          ? (_openBlock(), _createElementBlock("button", {
                              key: 0,
                              class: "btn btn-secondary",
                              onClick: $event => (editLesson(lesson)),
                              "aria-label": 'Editar aula de '+date(lesson.lesson_date)
                            }, "Editar aula", 8, ["onClick", "aria-label"]))
                          : _createCommentVNode("", true)])]))
                      }), 128))])
                    ]))
                  : _createCommentVNode("", true),
                (show('diaries','attendance') && state.selectedLesson)
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 4,
                      class: "panel x-card"
                    }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("div", null, [_createElementVNode("h2", {
                      id: "diary-attendance-heading",
                      tabindex: "-1"
                    }, "Chamada · " + _toDisplayString(date(state.selectedLesson.lesson_date)), 1), _createElementVNode("p", null, _toDisplayString(state.selectedLesson.content), 1)]), _createElementVNode("button", {
                      class: "btn btn-secondary",
                      onClick: closeAttendance
                    }, "Fechar chamada", 8, ["onClick"])]), (!state.attendance.length)
                      ? (_openBlock(), _createElementBlock("p", {
                          key: 0,
                          class: "empty"
                        }, "Nenhum aluno estava matriculado nesta turma na data da aula."))
                      : (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
                          _createElementVNode("p", {
                            role: "status",
                            "aria-live": "polite"
                          }, _toDisplayString(state.attendance.length-pendingAttendance) + " de " + _toDisplayString(state.attendance.length) + " alunos com frequência marcada · " + _toDisplayString(pendingAttendance) + " pendente(s)", 1),
                          (can('diary.attendance') && state.selected.status==='open')
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 0,
                                class: "btn btn-secondary",
                                onClick: markPendingPresent,
                                disabled: !pendingAttendance
                              }, "Marcar pendentes como presentes", 8, ["onClick", "disabled"]))
                            : _createCommentVNode("", true),
                          _createElementVNode("div", { class: "x-list" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.attendance, (r) => {
                            return (_openBlock(), _createElementBlock("fieldset", {
                              key: r.enrollment_id,
                              class: "diary-roll-row",
                              disabled: state.selected.status!=='open'||!can('diary.attendance')
                            }, [_createElementVNode("legend", null, _toDisplayString(r.name) + " · " + _toDisplayString(r.number), 1), _createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Situação"), _withDirectives(_createElementVNode("select", {
                              "onUpdate:modelValue": $event => ((r.attendance.status) = $event),
                              "aria-label": 'Frequência de '+r.name
                            }, [
                              _createElementVNode("option", {
                                value: "",
                                disabled: Boolean(r.attendance.version)
                              }, "Sem lançamento", 8, ["disabled"]),
                              _createElementVNode("option", { value: "present" }, "Presente"),
                              _createElementVNode("option", { value: "absent" }, "Falta"),
                              _createElementVNode("option", { value: "justified_absence" }, "Falta justificada")
                            ], 8, ["onUpdate:modelValue", "aria-label"]), [[_vModelSelect, r.attendance.status]])]), _createElementVNode("label", null, [_createTextVNode("Observação"), _withDirectives(_createElementVNode("input", {
                              "onUpdate:modelValue": $event => ((r.attendance.note) = $event),
                              disabled: !r.attendance.status,
                              maxlength: "500",
                              "aria-label": 'Observação de '+r.name
                            }, null, 8, ["onUpdate:modelValue", "disabled", "aria-label"]), [[_vModelText, r.attendance.note]])])])], 8, ["disabled"]))
                          }), 128))]),
                          (state.selected.status==='open' && can('diary.attendance'))
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 1,
                                class: "btn btn-primary",
                                onClick: $event => (save(saveAttendance)),
                                disabled: !changedAttendance.length
                              }, "Salvar chamada (" + _toDisplayString(changedAttendance.length) + ")", 9, ["onClick", "disabled"]))
                            : _createCommentVNode("", true)
                        ], 64))]))
                  : _createCommentVNode("", true),
                (show('review'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 5,
                      class: "panel x-card"
                    }, [
                      _createElementVNode("h2", null, "Revisão e fechamento"),
                      (state.selected.status==='open')
                        ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [_createElementVNode("p", null, "O diário está aberto para lançamentos. Envie-o para revisão quando estiver pronto."), (can('diary.write'))
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 0,
                                class: "btn btn-primary",
                                onClick: submitDiary
                              }, "Enviar para revisão", 8, ["onClick"]))
                            : _createCommentVNode("", true)], 64))
                        : (state.selected.status==='submitted')
                          ? (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [_createElementVNode("p", { class: "alert info" }, "Diário enviado e aguardando revisão da coordenação."), (can('diary.review'))
                              ? (_openBlock(), _createElementBlock("button", {
                                  key: 0,
                                  class: "btn btn-primary",
                                  onClick: reviewDiary
                                }, "Marcar como revisado", 8, ["onClick"]))
                              : _createCommentVNode("", true)], 64))
                          : (state.selected.status==='reviewed')
                            ? (_openBlock(), _createElementBlock(_Fragment, { key: 2 }, [_createElementVNode("p", { class: "alert info" }, "Diário revisado pela coordenação."), (can('diary.reopen') && state.history.closures.some(c=>c.active && c.academic_period_id))
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 0,
                                    class: "btn btn-secondary",
                                    onClick: $event => (save(resumeDiary))
                                  }, "Continuar lançamentos nos períodos abertos", 8, ["onClick"]))
                                : _createCommentVNode("", true), (can('diary.close'))
                                ? (_openBlock(), _createElementBlock("div", {
                                    key: 1,
                                    class: "x-form"
                                  }, [_createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Período do fechamento"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.closePeriod) = $event) }, [_createElementVNode("option", { value: "" }, "Diário completo"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                                    return (_openBlock(), _createElementBlock("option", {
                                      key: p.id,
                                      value: p.id
                                    }, _toDisplayString(p.name), 9, ["value"]))
                                  }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.closePeriod]])]), _createElementVNode("label", null, [_createTextVNode("Justificativa / conferência"), _withDirectives(_createElementVNode("input", {
                                    "onUpdate:modelValue": $event => ((state.closeReason) = $event),
                                    minlength: "3",
                                    maxlength: "1000"
                                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.closeReason]])])]), _createElementVNode("button", {
                                    class: "btn btn-primary",
                                    onClick: $event => (save(closeDiary))
                                  }, _toDisplayString(state.closePeriod?'Fechar período':'Fechar diário'), 9, ["onClick"])]))
                                : _createCommentVNode("", true)], 64))
                            : (state.selected.status==='closed')
                              ? (_openBlock(), _createElementBlock("p", {
                                  key: 3,
                                  class: "alert info"
                                }, "Diário fechado. Alterações exigem reabertura formal e ficam registradas no histórico."))
                              : _createCommentVNode("", true),
                      ((state.selected.status!=='open' || state.history.closures.some(c=>c.active)) && can('diary.reopen'))
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 4,
                            class: "x-form"
                          }, [(state.history.closures.some(c=>c.active))
                            ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Fechamento a reabrir"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.reopenPeriod) = $event) }, [_createElementVNode("option", { value: "" }, _toDisplayString(state.history.closures.some(c=>c.active&&!c.academic_period_id)?'Diário completo':'Selecione o período'), 1), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.history.closures.filter(c=>c.active&&c.academic_period_id), (c) => {
                                return (_openBlock(), _createElementBlock("option", {
                                  key: c.id,
                                  value: c.academic_period_id
                                }, _toDisplayString(state.periods.find(p=>p.id===c.academic_period_id)?.name), 9, ["value"]))
                              }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.reopenPeriod]])]))
                            : _createCommentVNode("", true), _createElementVNode("label", null, [_createTextVNode("Motivo da reabertura"), _withDirectives(_createElementVNode("textarea", {
                            "onUpdate:modelValue": $event => ((state.reopenReason) = $event),
                            minlength: "10",
                            maxlength: "1000",
                            rows: "2"
                          }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.reopenReason]])]), _createElementVNode("button", {
                            class: "btn btn-secondary",
                            disabled: state.reopenReason.length<10,
                            onClick: $event => (save(reopenDiary))
                          }, "Reabrir com justificativa", 8, ["disabled", "onClick"])]))
                        : _createCommentVNode("", true),
                      _createElementVNode("h3", null, "Histórico"),
                      _createElementVNode("div", { class: "table-wrap" }, [_createElementVNode("table", null, [_createElementVNode("thead", null, [_createElementVNode("tr", null, [_createElementVNode("th", null, "Tipo"), _createElementVNode("th", null, "Data"), _createElementVNode("th", null, "Hash / motivo")])]), _createElementVNode("tbody", null, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.history.closures, (c) => {
                        return (_openBlock(), _createElementBlock("tr", { key: 'c'+c.id }, [_createElementVNode("td", null, "Fechamento"), _createElementVNode("td", null, _toDisplayString(date(c.closed_at)), 1), _createElementVNode("td", null, [_createElementVNode("code", null, _toDisplayString(c.snapshot_hash), 1)])]))
                      }), 128)), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.history.revisions, (r) => {
                        return (_openBlock(), _createElementBlock("tr", { key: 'r'+r.id }, [_createElementVNode("td", null, "Reabertura"), _createElementVNode("td", null, _toDisplayString(date(r.reopened_at)), 1), _createElementVNode("td", null, _toDisplayString(r.reason), 1)]))
                      }), 128))])])])
                    ]))
                  : _createCommentVNode("", true)
              ], 64))
            : _createCommentVNode("", true)], 64))
        : _createCommentVNode("", true),
      (state.tab==='planning')
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 9 }, [(state.selected)
            ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [(can('diary.write') && state.selected.status==='open')
                ? (_openBlock(), _createElementBlock("section", {
                    key: 0,
                    class: "panel x-card"
                  }, [_createElementVNode("h2", {
                    id: "diary-plan-heading",
                    tabindex: "-1"
                  }, _toDisplayString(state.planEditing?'Editar planejamento':'Planejamento curricular') + " · " + _toDisplayString(state.selected.class_name) + " · " + _toDisplayString(state.selected.component_name), 1), _createElementVNode("form", {
                    class: "x-form",
                    onSubmit: _withModifiers($event => (save(createPlan)), ["prevent"])
                  }, [
                    _createElementVNode("label", null, [_createTextVNode("Período"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.planForm.academic_period_id) = $event) }, [_createElementVNode("option", { value: "" }, "Planejamento geral"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                      return (_openBlock(), _createElementBlock("option", {
                        key: p.id,
                        value: p.id
                      }, _toDisplayString(p.name), 9, ["value"]))
                    }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.planForm.academic_period_id]])]),
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.fields.fields.filter(f=>f.scope==='plan'), (field) => {
                      return (_openBlock(), _createElementBlock("label", { key: field.id }, [_createTextVNode(_toDisplayString(field.label) + " ", 1), (state.fields.standard_columns[field.id]==='bncc_references')
                        ? _withDirectives((_openBlock(), _createElementBlock("input", {
                            key: 0,
                            "onUpdate:modelValue": $event => ((state.planForm.bncc_references) = $event),
                            placeholder: "Separe códigos por espaço, vírgula ou ponto e vírgula"
                          }, null, 8, ["onUpdate:modelValue"])), [[_vModelText, state.planForm.bncc_references]])
                        : (state.fields.standard_columns[field.id])
                          ? _withDirectives((_openBlock(), _createElementBlock("textarea", {
                              key: 1,
                              "onUpdate:modelValue": $event => ((state.planForm[state.fields.standard_columns[field.id]]) = $event),
                              maxlength: state.fields.standard_columns[field.id]==='resources'?4000:8000,
                              rows: "2"
                            }, null, 8, ["onUpdate:modelValue", "maxlength"])), [[_vModelText, state.planForm[state.fields.standard_columns[field.id]]]])
                          : _withDirectives((_openBlock(), _createElementBlock("textarea", {
                              key: 2,
                              "onUpdate:modelValue": $event => ((state.planValues[field.id]) = $event),
                              maxlength: "4000",
                              rows: "2"
                            }, null, 8, ["onUpdate:modelValue"])), [[_vModelText, state.planValues[field.id]]])]))
                    }), 128)),
                    _createElementVNode("label", null, [_createTextVNode("Situação do planejamento"), _withDirectives(_createElementVNode("select", {
                      "onUpdate:modelValue": $event => ((state.planForm.status) = $event),
                      "aria-label": "Situação do planejamento"
                    }, [_createElementVNode("option", { value: "draft" }, "Rascunho"), _createElementVNode("option", { value: "published" }, "Publicado"), (state.planEditing)
                      ? (_openBlock(), _createElementBlock("option", {
                          key: 0,
                          value: "archived"
                        }, "Arquivado"))
                      : _createCommentVNode("", true)], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.planForm.status]])]),
                    _createElementVNode("div", { class: "actions" }, [_createElementVNode("button", { class: "btn btn-primary" }, "Salvar planejamento"), (state.planEditing)
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          type: "button",
                          class: "btn btn-secondary",
                          onClick: resetPlan
                        }, "Cancelar edição", 8, ["onClick"]))
                      : _createCommentVNode("", true)])
                  ], 40, ["onSubmit"])]))
                : _createCommentVNode("", true), _createElementVNode("section", { class: "panel x-card" }, [_createElementVNode("h2", null, "Planejamentos registrados"), (!state.plans.length)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 0,
                    class: "empty"
                  }, "Nenhum planejamento registrado."))
                : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.plans, (p) => {
                return (_openBlock(), _createElementBlock("article", {
                  key: p.id,
                  class: "x-charge"
                }, [_createElementVNode("strong", null, _toDisplayString(state.periods.find(period=>period.id===p.academic_period_id)?.name||'Planejamento geral') + " · " + _toDisplayString(label(p.status)), 1), (storedFields(p).length)
                  ? (_openBlock(), _createElementBlock("dl", { key: 0 }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(storedFields(p), (field) => {
                      return (_openBlock(), _createElementBlock(_Fragment, { key: field.id }, [_createElementVNode("dt", null, _toDisplayString(field.label), 1), _createElementVNode("dd", null, _toDisplayString(field.value), 1)], 64))
                    }), 128))]))
                  : _createCommentVNode("", true), (can('diary.write') && state.selected.status==='open')
                  ? (_openBlock(), _createElementBlock("button", {
                      key: 1,
                      class: "btn btn-secondary",
                      onClick: $event => (editPlan(p))
                    }, "Editar planejamento", 8, ["onClick"]))
                  : _createCommentVNode("", true)]))
              }), 128))])], 64))
            : _createCommentVNode("", true)], 64))
        : _createCommentVNode("", true),
      (state.tab==='assessments')
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 10 }, [(state.selected)
            ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                (show('rules') && can('diary.configure'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 0,
                      class: "panel x-card"
                    }, [_createElementVNode("h2", null, "Regra de avaliação e consolidação"), _createElementVNode("form", {
                      class: "x-form",
                      onSubmit: _withModifiers($event => (save(saveAssessmentRule)), ["prevent"])
                    }, [
                      _createElementVNode("div", { class: "x-grid" }, [
                        _createElementVNode("label", null, [_createTextVNode("Período"), _withDirectives(_createElementVNode("select", {
                          "onUpdate:modelValue": $event => ((state.assessmentRuleForm.period_id) = $event),
                          onChange: $event => (selectRulePeriod(state.assessmentRuleForm.period_id)),
                          required: ""
                        }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                          return (_openBlock(), _createElementBlock("option", {
                            key: p.id,
                            value: p.id
                          }, _toDisplayString(p.name), 9, ["value"]))
                        }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.assessmentRuleForm.period_id]])]),
                        _createElementVNode("label", null, [_createTextVNode("Método"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.assessmentRuleForm.method) = $event) }, [_createElementVNode("option", { value: "arithmetic" }, "Média aritmética"), _createElementVNode("option", { value: "weighted" }, "Média ponderada"), _createElementVNode("option", { value: "concept" }, "Conceitual por escala ordenada")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assessmentRuleForm.method]])]),
                        (state.assessmentRuleForm.method!=='concept')
                          ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Escala máxima"), _withDirectives(_createElementVNode("input", {
                              type: "number",
                              min: "0.0001",
                              step: "0.0001",
                              "onUpdate:modelValue": $event => ((state.assessmentRuleForm.scale_max) = $event)
                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentRuleForm.scale_max]])]))
                          : _createCommentVNode("", true),
                        (state.assessmentRuleForm.method!=='concept')
                          ? (_openBlock(), _createElementBlock("label", { key: 1 }, [_createTextVNode("Casas decimais"), _withDirectives(_createElementVNode("input", {
                              type: "number",
                              min: "0",
                              max: "4",
                              "onUpdate:modelValue": $event => ((state.assessmentRuleForm.decimal_places) = $event)
                            }, null, 8, ["onUpdate:modelValue"]), [[
                              _vModelText,
                              state.assessmentRuleForm.decimal_places,
                              void 0,
                              { number: true }
                            ]])]))
                          : _createCommentVNode("", true)
                      ]),
                      (state.assessmentRuleForm.method==='concept')
                        ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Conceitos em ordem"), _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": $event => ((state.assessmentRuleForm.concept_scale) = $event),
                            placeholder: "Insuficiente, Em desenvolvimento, Adequado"
                          }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentRuleForm.concept_scale]])]))
                        : _createCommentVNode("", true),
                      _createElementVNode("div", { class: "x-grid" }, [
                        (state.assessmentRuleForm.method!=='concept')
                          ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Limite mínimo"), _withDirectives(_createElementVNode("input", {
                              type: "number",
                              min: "0",
                              step: "0.0001",
                              "onUpdate:modelValue": $event => ((state.assessmentRuleForm.minimum_score) = $event)
                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentRuleForm.minimum_score]])]))
                          : _createCommentVNode("", true),
                        _createElementVNode("label", null, [_createTextVNode("Recuperação"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.assessmentRuleForm.recovery_mode) = $event) }, [
                          _createElementVNode("option", { value: "none" }, "Ignorar na consolidação"),
                          _createElementVNode("option", { value: "replace" }, "Substituir"),
                          _createElementVNode("option", { value: "higher" }, "Manter maior resultado"),
                          _createElementVNode("option", { value: "mean" }, "Média entre resultado e recuperação")
                        ], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assessmentRuleForm.recovery_mode]])]),
                        _createElementVNode("label", null, [_createTextVNode("Limite de frequência (%)"), _withDirectives(_createElementVNode("input", {
                          type: "number",
                          min: "0",
                          max: "100",
                          step: "0.01",
                          "onUpdate:modelValue": $event => ((state.assessmentRuleForm.minimum_attendance_percent) = $event)
                        }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentRuleForm.minimum_attendance_percent]])]),
                        (state.assessmentRuleForm.minimum_attendance_percent)
                          ? (_openBlock(), _createElementBlock("label", { key: 1 }, [_createTextVNode("Falta justificada conta como presença?"), _withDirectives(_createElementVNode("select", {
                              "onUpdate:modelValue": $event => ((state.assessmentRuleForm.justified_absence_counts_as_present) = $event),
                              required: ""
                            }, [_createElementVNode("option", { value: "" }, "Selecione"), _createElementVNode("option", { value: "true" }, "Sim"), _createElementVNode("option", { value: "false" }, "Não")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assessmentRuleForm.justified_absence_counts_as_present]])]))
                          : _createCommentVNode("", true)
                      ]),
                      _createElementVNode("label", null, [_withDirectives(_createElementVNode("input", {
                        type: "checkbox",
                        "onUpdate:modelValue": $event => ((state.assessmentRuleForm.required_opinion) = $event)
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelCheckbox, state.assessmentRuleForm.required_opinion]]), _createTextVNode(" Exigir parecer final")]),
                      _createElementVNode("button", {
                        class: "btn btn-primary",
                        disabled: !state.assessmentRuleForm.period_id
                      }, "Salvar regra", 8, ["disabled"])
                    ], 40, ["onSubmit"]), _createElementVNode("p", { class: "muted" }, "Salve a regra. Em Resultados do período, use Consolidar agora para atualizar os resultados.")]))
                  : _createCommentVNode("", true),
                (show('results'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 1,
                      class: "panel x-card"
                    }, [
                      _createElementVNode("div", { class: "x-heading" }, [_createElementVNode("div", null, [_createElementVNode("h2", null, "Resultados do período"), _createElementVNode("p", null, "Consulte as notas e a frequência consolidadas pela coordenação.")])]),
                      _createElementVNode("div", { class: "x-filter" }, [_createElementVNode("label", null, [_createTextVNode("Período"), _withDirectives(_createElementVNode("select", {
                        "onUpdate:modelValue": $event => ((state.assessmentRuleForm.period_id) = $event),
                        onChange: $event => {selectRulePeriod(state.assessmentRuleForm.period_id);state.periodResults=[]}
                      }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                        return (_openBlock(), _createElementBlock("option", {
                          key: p.id,
                          value: p.id
                        }, _toDisplayString(p.name), 9, ["value"]))
                      }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.assessmentRuleForm.period_id]])]), _createElementVNode("button", {
                        class: "btn btn-secondary",
                        onClick: loadPeriodResults,
                        disabled: !state.assessmentRuleForm.period_id
                      }, "Consultar", 8, ["onClick", "disabled"]), (can('diary.review') && ['open','reviewed'].includes(state.selected.status))
                        ? (_openBlock(), _createElementBlock("button", {
                            key: 0,
                            class: "btn btn-primary",
                            onClick: consolidatePeriod,
                            disabled: !state.assessmentRuleForm.period_id
                          }, "Consolidar agora", 8, ["onClick", "disabled"]))
                        : _createCommentVNode("", true)]),
                      (state.periodResults.some(r=>r.requires_recalculation))
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 0,
                            class: "alert warning"
                          }, "Há resultados calculados com uma regra anterior de avaliação ou frequência. A coordenação deve consolidar novamente o período."))
                        : _createCommentVNode("", true),
                      (state.periodResults.length)
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 1,
                            class: "table-wrap"
                          }, [_createElementVNode("table", null, [_createElementVNode("thead", null, [_createElementVNode("tr", null, [
                            _createElementVNode("th", null, "Aluno"),
                            _createElementVNode("th", null, "Resultado"),
                            _createElementVNode("th", null, "Frequência"),
                            _createElementVNode("th", null, "Situação"),
                            _createElementVNode("th", null, "Observações")
                          ])]), _createElementVNode("tbody", null, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.periodResults, (r) => {
                            return (_openBlock(), _createElementBlock("tr", { key: r.id }, [
                              _createElementVNode("td", null, [_createElementVNode("strong", null, _toDisplayString(r.student_name), 1), _createElementVNode("small", null, _toDisplayString(r.student_number), 1)]),
                              _createElementVNode("td", null, _toDisplayString(r.numeric_value??r.concept_value??'—'), 1),
                              _createElementVNode("td", null, _toDisplayString(r.requires_recalculation?'Recalcular':r.calculation?.attendance_percent!=null?Number(r.calculation.attendance_percent).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—'), 1),
                              _createElementVNode("td", null, _toDisplayString(label(r.status)), 1),
                              _createElementVNode("td", null, _toDisplayString((r.flags||[]).map(label).join(', ')||'—'), 1)
                            ]))
                          }), 128))])])]))
                        : _createCommentVNode("", true)
                    ]))
                  : _createCommentVNode("", true),
                (show('assessments') && state.selected.status==='open' && can('diary.assessments'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 2,
                      class: "panel x-card"
                    }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("h2", null, _toDisplayString(state.assessmentEditing?'Editar avaliação':'Nova avaliação'), 1), (state.assessmentEditing)
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          class: "btn btn-secondary small-button",
                          onClick: cancelAssessmentEdit
                        }, "Cancelar edição", 8, ["onClick"]))
                      : _createCommentVNode("", true)]), _createElementVNode("form", {
                      class: "x-form",
                      onSubmit: _withModifiers($event => (save(createAssessment)), ["prevent"])
                    }, [
                      _createElementVNode("div", { class: "x-grid" }, [
                        _createElementVNode("label", null, [_createTextVNode("Título"), _withDirectives(_createElementVNode("input", {
                          "onUpdate:modelValue": $event => ((state.assessmentForm.title) = $event),
                          required: "",
                          maxlength: "160"
                        }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentForm.title]])]),
                        _createElementVNode("label", null, [_createTextVNode("Tipo"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.assessmentForm.kind) = $event) }, [
                          _createElementVNode("option", { value: "activity" }, "Atividade"),
                          _createElementVNode("option", { value: "exam" }, "Prova"),
                          _createElementVNode("option", { value: "project" }, "Projeto"),
                          _createElementVNode("option", { value: "recovery" }, "Recuperação"),
                          (!['activity','exam','project','recovery'].includes(state.assessmentForm.kind))
                            ? (_openBlock(), _createElementBlock("option", {
                                key: 0,
                                value: state.assessmentForm.kind
                              }, _toDisplayString(state.assessmentForm.kind), 9, ["value"]))
                            : _createCommentVNode("", true)
                        ], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assessmentForm.kind]])]),
                        _createElementVNode("label", null, [_createTextVNode("Data"), _withDirectives(_createElementVNode("input", {
                          type: "date",
                          "onUpdate:modelValue": $event => ((state.assessmentForm.assessment_date) = $event),
                          required: ""
                        }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentForm.assessment_date]])]),
                        _createElementVNode("label", null, [_createTextVNode("Período"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.assessmentForm.academic_period_id) = $event) }, [_createElementVNode("option", { value: "" }, "Sem período"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                          return (_openBlock(), _createElementBlock("option", {
                            key: p.id,
                            value: p.id
                          }, _toDisplayString(p.name), 9, ["value"]))
                        }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assessmentForm.academic_period_id]])]),
                        _createElementVNode("label", null, [_createTextVNode("Forma de resultado"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.assessmentForm.value_type) = $event) }, [_createElementVNode("option", { value: "numeric" }, "Nota numérica"), _createElementVNode("option", { value: "concept" }, "Conceito")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assessmentForm.value_type]])]),
                        (state.assessmentForm.value_type==='numeric')
                          ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Valor máximo"), _withDirectives(_createElementVNode("input", {
                              type: "number",
                              min: "0.01",
                              step: "0.01",
                              "onUpdate:modelValue": $event => ((state.assessmentForm.max_score) = $event),
                              required: ""
                            }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentForm.max_score]])]))
                          : _createCommentVNode("", true),
                        _createElementVNode("label", null, [_createTextVNode("Peso da avaliação"), _withDirectives(_createElementVNode("input", {
                          type: "number",
                          min: "0.0001",
                          step: "0.0001",
                          "onUpdate:modelValue": $event => ((state.assessmentForm.weight) = $event)
                        }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentForm.weight]])]),
                        _createElementVNode("label", null, [_createTextVNode("Situação"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.assessmentForm.status) = $event) }, [_createElementVNode("option", { value: "draft" }, "Rascunho"), _createElementVNode("option", { value: "published" }, "Publicada · entra na consolidação"), (state.assessmentEditing)
                          ? (_openBlock(), _createElementBlock("option", {
                              key: 0,
                              value: "closed"
                            }, "Fechada · notas bloqueadas"))
                          : _createCommentVNode("", true)], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.assessmentForm.status]])])
                      ]),
                      _createElementVNode("label", null, [_createTextVNode("Descrição"), _withDirectives(_createElementVNode("textarea", {
                        "onUpdate:modelValue": $event => ((state.assessmentForm.description) = $event),
                        rows: "2"
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentForm.description]])]),
                      _createElementVNode("label", null, [_createTextVNode("Habilidades avaliadas"), _withDirectives(_createElementVNode("textarea", {
                        "onUpdate:modelValue": $event => ((state.assessmentForm.skills) = $event),
                        rows: "2"
                      }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.assessmentForm.skills]])]),
                      _createElementVNode("button", { class: "btn btn-primary" }, _toDisplayString(state.assessmentEditing?'Salvar avaliação':'Criar avaliação'), 1)
                    ], 40, ["onSubmit"])]))
                  : _createCommentVNode("", true),
                (show('assessments'))
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 3,
                      class: "panel x-card"
                    }, [_createElementVNode("h2", {
                      id: "diary-grade-heading",
                      tabindex: "-1"
                    }, "Avaliações registradas"), (!state.assessments.length)
                      ? (_openBlock(), _createElementBlock("p", {
                          key: 0,
                          class: "empty"
                        }, "Nenhuma avaliação cadastrada neste diário."))
                      : _createCommentVNode("", true), _createElementVNode("div", { class: "x-list" }, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.assessments, (a) => {
                      return (_openBlock(), _createElementBlock("article", {
                        key: a.id,
                        class: "x-record"
                      }, [_createElementVNode("div", null, [_createElementVNode("strong", null, _toDisplayString(a.title), 1), _createElementVNode("span", null, _toDisplayString(date(a.assessment_date)) + " · " + _toDisplayString(a.value_type==='numeric'?'Numérica':'Conceitual') + " · " + _toDisplayString(a.result_count) + " resultado(s)", 1), _createElementVNode("small", null, _toDisplayString(label(a.status)), 1)]), _createElementVNode("div", { class: "actions" }, [(state.selected.status==='open' && can('diary.assessments'))
                        ? (_openBlock(), _createElementBlock("button", {
                            key: 0,
                            class: "btn btn-secondary small-button",
                            onClick: $event => (editAssessment(a))
                          }, "Editar avaliação", 8, ["onClick"]))
                        : _createCommentVNode("", true), _createElementVNode("button", {
                        class: "btn btn-primary small-button",
                        onClick: $event => (openAssessment(a))
                      }, _toDisplayString(state.selected.status==='open' && a.status!=='closed' && can('diary.assessments')?'Lançar notas':'Consultar notas'), 9, ["onClick"])])]))
                    }), 128))])]))
                  : _createCommentVNode("", true),
                (show('assessments') && state.selectedAssessment)
                  ? (_openBlock(), _createElementBlock("section", {
                      key: 4,
                      class: "panel x-card"
                    }, [
                      _createElementVNode("div", { class: "x-heading" }, [_createElementVNode("div", null, [_createElementVNode("h2", null, _toDisplayString(state.selectedAssessment.title), 1), _createElementVNode("p", null, _toDisplayString(date(state.selectedAssessment.assessment_date)), 1)]), _createElementVNode("button", {
                        class: "btn btn-secondary",
                        onClick: $event => (state.selectedAssessment=null)
                      }, "Fechar", 8, ["onClick"])]),
                      (state.selectedAssessment.status!=='closed')
                        ? (_openBlock(), _createElementBlock("p", {
                            key: 0,
                            class: "small muted"
                          }, "Você pode salvar as notas preenchidas e concluir as demais depois."))
                        : _createCommentVNode("", true),
                      _createElementVNode("div", { class: "table-wrap" }, [_createElementVNode("table", null, [_createElementVNode("thead", null, [_createElementVNode("tr", null, [_createElementVNode("th", null, "Aluno"), _createElementVNode("th", null, "Resultado"), _createElementVNode("th", null, "Observação")])]), _createElementVNode("tbody", null, [(_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.assessmentRoster, (r) => {
                        return (_openBlock(), _createElementBlock("tr", { key: r.enrollment_id }, [_createElementVNode("td", null, [_createElementVNode("strong", null, _toDisplayString(r.name), 1), _createElementVNode("small", null, _toDisplayString(r.number), 1)]), _createElementVNode("td", null, [(state.selectedAssessment.value_type==='numeric')
                          ? _withDirectives((_openBlock(), _createElementBlock("input", {
                              key: 0,
                              type: "number",
                              min: "0",
                              max: state.selectedAssessment.max_score,
                              step: "0.01",
                              "onUpdate:modelValue": $event => ((r.result.numeric_score) = $event),
                              "aria-label": 'Nota de '+r.name,
                              disabled: state.selected.status!=='open'||state.selectedAssessment.status==='closed'||!can('diary.assessments')
                            }, null, 8, ["max", "onUpdate:modelValue", "aria-label", "disabled"])), [[_vModelText, r.result.numeric_score]])
                          : _withDirectives((_openBlock(), _createElementBlock("input", {
                              key: 1,
                              "onUpdate:modelValue": $event => ((r.result.concept) = $event),
                              maxlength: "80",
                              "aria-label": 'Conceito de '+r.name,
                              disabled: state.selected.status!=='open'||state.selectedAssessment.status==='closed'||!can('diary.assessments')
                            }, null, 8, ["onUpdate:modelValue", "aria-label", "disabled"])), [[_vModelText, r.result.concept]])]), _createElementVNode("td", null, [_withDirectives(_createElementVNode("input", {
                          "onUpdate:modelValue": $event => ((r.result.note) = $event),
                          maxlength: "1000",
                          "aria-label": 'Observação de '+r.name,
                          disabled: state.selected.status!=='open'||state.selectedAssessment.status==='closed'||!can('diary.assessments')
                        }, null, 8, ["onUpdate:modelValue", "aria-label", "disabled"]), [[_vModelText, r.result.note]])])]))
                      }), 128))])])]),
                      (state.selected.status==='open' && state.selectedAssessment.status!=='closed' && can('diary.assessments'))
                        ? (_openBlock(), _createElementBlock("button", {
                            key: 1,
                            class: "btn btn-primary",
                            onClick: $event => (save(saveAssessmentResults)),
                            disabled: !state.assessmentRoster.length
                          }, "Salvar resultados", 8, ["onClick", "disabled"]))
                        : _createCommentVNode("", true)
                    ]))
                  : _createCommentVNode("", true)
              ], 64))
            : _createCommentVNode("", true)], 64))
        : _createCommentVNode("", true),
      (state.tab==='opinions')
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 11 }, [(state.selected)
            ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [(state.selected.status==='open' && can('diary.write'))
                ? (_openBlock(), _createElementBlock("section", {
                    key: 0,
                    class: "panel x-card"
                  }, [_createElementVNode("h2", null, "Parecer descritivo"), _createElementVNode("form", {
                    class: "x-form",
                    onSubmit: _withModifiers($event => (save(saveOpinion)), ["prevent"])
                  }, [_createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Aluno"), _withDirectives(_createElementVNode("select", {
                    "onUpdate:modelValue": $event => ((state.opinionForm.enrollment_id) = $event),
                    required: ""
                  }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.selected.roster||[], (r) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: r.enrollment_id,
                      value: r.enrollment_id
                    }, _toDisplayString(r.name) + " · " + _toDisplayString(r.number), 9, ["value"]))
                  }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.opinionForm.enrollment_id]])]), _createElementVNode("label", null, [_createTextVNode("Período"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.opinionForm.academic_period_id) = $event) }, [_createElementVNode("option", { value: "" }, "Geral"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: p.id,
                      value: p.id
                    }, _toDisplayString(p.name), 9, ["value"]))
                  }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.opinionForm.academic_period_id]])]), _createElementVNode("label", null, [_createTextVNode("Situação"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.opinionForm.status) = $event) }, [_createElementVNode("option", { value: "draft" }, "Rascunho"), (can('diary.review'))
                    ? (_openBlock(), _createElementBlock("option", {
                        key: 0,
                        value: "reviewed"
                      }, "Revisado"))
                    : _createCommentVNode("", true), (can('diary.review'))
                    ? (_openBlock(), _createElementBlock("option", {
                        key: 1,
                        value: "final"
                      }, "Final"))
                    : _createCommentVNode("", true)], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.opinionForm.status]])])]), _createElementVNode("label", null, [_createTextVNode("Texto"), _withDirectives(_createElementVNode("textarea", {
                    "onUpdate:modelValue": $event => ((state.opinionForm.text) = $event),
                    required: "",
                    minlength: "2",
                    maxlength: "12000",
                    rows: "5"
                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.opinionForm.text]])]), _createElementVNode("button", { class: "btn btn-primary" }, "Salvar parecer")], 40, ["onSubmit"])]))
                : _createCommentVNode("", true), _createElementVNode("section", { class: "panel x-card" }, [_createElementVNode("h2", null, "Pareceres registrados"), (!state.opinions.length)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 0,
                    class: "empty"
                  }, "Nenhum parecer registrado."))
                : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.opinions, (o) => {
                return (_openBlock(), _createElementBlock("article", {
                  key: o.id,
                  class: "x-charge"
                }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("strong", null, _toDisplayString(label(o.status)), 1), _createElementVNode("small", null, _toDisplayString(date(o.updated_at)), 1)]), _createElementVNode("p", { class: "preserve-lines" }, _toDisplayString(o.text), 1)]))
              }), 128))])], 64))
            : _createCommentVNode("", true)], 64))
        : _createCommentVNode("", true),
      (state.tab==='records')
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 12 }, [(state.selected)
            ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [(state.selected.status==='open' && can('diary.write'))
                ? (_openBlock(), _createElementBlock("section", {
                    key: 0,
                    class: "panel x-card"
                  }, [_createElementVNode("h2", null, "Novo registro pedagógico"), _createElementVNode("form", {
                    class: "x-form",
                    onSubmit: _withModifiers($event => (save(createPedagogicalRecord)), ["prevent"])
                  }, [_createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Aluno"), _withDirectives(_createElementVNode("select", {
                    "onUpdate:modelValue": $event => ((state.pedagogicalForm.enrollment_id) = $event),
                    required: ""
                  }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.selected.roster||[], (r) => {
                    return (_openBlock(), _createElementBlock("option", {
                      key: r.enrollment_id,
                      value: r.enrollment_id
                    }, _toDisplayString(r.name) + " · " + _toDisplayString(r.number), 9, ["value"]))
                  }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.pedagogicalForm.enrollment_id]])]), _createElementVNode("label", null, [_createTextVNode("Data"), _withDirectives(_createElementVNode("input", {
                    type: "date",
                    "onUpdate:modelValue": $event => ((state.pedagogicalForm.record_date) = $event),
                    required: ""
                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.pedagogicalForm.record_date]])]), _createElementVNode("label", null, [_createTextVNode("Tipo"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.pedagogicalForm.kind) = $event) }, [
                    _createElementVNode("option", { value: "follow_up" }, "Acompanhamento"),
                    _createElementVNode("option", { value: "intervention" }, "Intervenção"),
                    _createElementVNode("option", { value: "recovery" }, "Recuperação"),
                    _createElementVNode("option", { value: "adaptation" }, "Adaptação"),
                    _createElementVNode("option", { value: "referral" }, "Encaminhamento"),
                    _createElementVNode("option", { value: "observation" }, "Observação")
                  ], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.pedagogicalForm.kind]])])]), _createElementVNode("label", null, [_createTextVNode("Registro"), _withDirectives(_createElementVNode("textarea", {
                    "onUpdate:modelValue": $event => ((state.pedagogicalForm.text) = $event),
                    required: "",
                    minlength: "2",
                    maxlength: "12000",
                    rows: "4"
                  }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.pedagogicalForm.text]])]), _createElementVNode("button", { class: "btn btn-primary" }, "Registrar")], 40, ["onSubmit"])]))
                : _createCommentVNode("", true), _createElementVNode("section", { class: "panel x-card" }, [_createElementVNode("h2", null, "Histórico pedagógico"), (!state.pedagogicalRecords.length)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 0,
                    class: "empty"
                  }, "Nenhum registro complementar."))
                : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.pedagogicalRecords, (r) => {
                return (_openBlock(), _createElementBlock("article", {
                  key: r.id,
                  class: "x-charge"
                }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("strong", null, _toDisplayString(label(r.kind)), 1), _createElementVNode("small", null, _toDisplayString(date(r.record_date)), 1)]), _createElementVNode("p", { class: "preserve-lines" }, _toDisplayString(r.text), 1)]))
              }), 128))])], 64))
            : _createCommentVNode("", true)], 64))
        : _createCommentVNode("", true),
      (state.selected && state.tab==='occurrences')
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 13 }, [(state.writingOccurrence && state.selected.status==='open' && can('diary.write'))
            ? (_openBlock(), _createElementBlock("section", {
                key: 0,
                class: "panel x-card diary-compose"
              }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("h2", {
                id: "occurrence-heading",
                tabindex: "-1"
              }, _toDisplayString(state.editingOccurrence?'Editar ocorrência':'Nova ocorrência pedagógica'), 1), _createElementVNode("button", {
                type: "button",
                class: "btn btn-secondary",
                onClick: $event => {resetOccurrence();discardDraft()}
              }, "Cancelar", 8, ["onClick"])]), _createElementVNode("form", {
                class: "x-form",
                onSubmit: _withModifiers($event => (save(saveOccurrence)), ["prevent"])
              }, [
                _createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Aluno"), _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((state.occurrenceForm.enrollment_id) = $event),
                  required: ""
                }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.selected.roster||[], (r) => {
                  return (_openBlock(), _createElementBlock("option", {
                    key: r.enrollment_id,
                    value: r.enrollment_id
                  }, _toDisplayString(r.name) + " · " + _toDisplayString(r.number), 9, ["value"]))
                }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.occurrenceForm.enrollment_id]])]), _createElementVNode("label", null, [_createTextVNode("Data"), _withDirectives(_createElementVNode("input", {
                  type: "date",
                  "onUpdate:modelValue": $event => ((state.occurrenceForm.occurrence_date) = $event),
                  required: ""
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.occurrenceForm.occurrence_date]])]), _createElementVNode("label", null, [_createTextVNode("Período"), _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((state.occurrenceForm.academic_period_id) = $event),
                  required: ""
                }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                  return (_openBlock(), _createElementBlock("option", {
                    key: p.id,
                    value: p.id
                  }, _toDisplayString(p.name), 9, ["value"]))
                }), 128))], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.occurrenceForm.academic_period_id]])])]),
                _createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Tipo"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.occurrenceForm.kind) = $event) }, [
                  _createElementVNode("option", { value: "positive" }, "Positiva"),
                  _createElementVNode("option", { value: "pedagogical" }, "Pedagógica"),
                  _createElementVNode("option", { value: "behavioral" }, "Comportamental"),
                  _createElementVNode("option", { value: "safety" }, "Segurança"),
                  _createElementVNode("option", { value: "other" }, "Outra")
                ], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.occurrenceForm.kind]])]), _createElementVNode("label", null, [_createTextVNode("Título"), _withDirectives(_createElementVNode("input", {
                  "onUpdate:modelValue": $event => ((state.occurrenceForm.title) = $event),
                  required: "",
                  minlength: "2",
                  maxlength: "160"
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.occurrenceForm.title]])]), (can('diary.review'))
                  ? (_openBlock(), _createElementBlock("label", { key: 0 }, [_createTextVNode("Situação"), _withDirectives(_createElementVNode("select", { "onUpdate:modelValue": $event => ((state.occurrenceForm.status) = $event) }, [_createElementVNode("option", { value: "draft" }, "Aguardando revisão"), _createElementVNode("option", { value: "reviewed" }, "Revisada")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.occurrenceForm.status]])]))
                  : _createCommentVNode("", true)]),
                _createElementVNode("label", null, [_createTextVNode("Descrição"), _withDirectives(_createElementVNode("textarea", {
                  "onUpdate:modelValue": $event => ((state.occurrenceForm.description) = $event),
                  required: "",
                  minlength: "2",
                  maxlength: "8000",
                  rows: "4"
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.occurrenceForm.description]])]),
                _createElementVNode("div", { class: "diary-actions" }, [_createElementVNode("p", null, "Uso interno. O registro não envia mensagem à família."), _createElementVNode("button", { class: "btn btn-primary" }, _toDisplayString(state.occurrenceForm.status==='reviewed'?'Concluir revisão':state.editingOccurrence?'Salvar alterações':'Registrar ocorrência'), 1)])
              ], 40, ["onSubmit"])]))
            : (_openBlock(), _createElementBlock("section", {
                key: 1,
                class: "panel x-card diary-history"
              }, [_createElementVNode("div", {
                class: "filter-bar review-toolbar",
                "data-workspace-filter": ""
              }, [
                _createElementVNode("label", { class: "search-field" }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true"
                }, [_createElementVNode("use", { href: "/ui-icons.svg#search" })])), _withDirectives(_createElementVNode("input", {
                  type: "search",
                  "onUpdate:modelValue": $event => ((state.occurrenceQuery) = $event),
                  placeholder: "Aluno, tipo ou título…",
                  "aria-label": "Buscar ocorrência"
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.occurrenceQuery]])]),
                _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((state.occurrenceStatus) = $event),
                  "aria-label": "Filtrar ocorrências por situação"
                }, [_createElementVNode("option", { value: "" }, "Todas as situações"), _createElementVNode("option", { value: "draft" }, "Aguardando revisão"), _createElementVNode("option", { value: "reviewed" }, "Revisadas")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.occurrenceStatus]]),
                _createElementVNode("small", { role: "status" }, _toDisplayString(matchingOccurrences.length) + " " + _toDisplayString(matchingOccurrences.length===1?'ocorrência':'ocorrências'), 1),
                (state.selected.status==='open' && can('diary.write'))
                  ? (_openBlock(), _createElementBlock("button", {
                      key: 0,
                      type: "button",
                      class: "btn btn-primary review-refresh",
                      onClick: $event => (writeOccurrence())
                    }, "Nova ocorrência", 8, ["onClick"]))
                  : _createCommentVNode("", true)
              ]), (!matchingOccurrences.length)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 0,
                    class: "empty"
                  }, _toDisplayString(state.occurrences.length?'Nenhuma ocorrência corresponde à busca.':'Nenhuma ocorrência registrada neste diário.'), 1))
                : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(matchingOccurrences, (o) => {
                return (_openBlock(), _createElementBlock("details", {
                  class: "diary-entry",
                  key: o.id
                }, [
                  _createElementVNode("summary", null, [_createElementVNode("span", null, [_createElementVNode("strong", null, _toDisplayString(o.title), 1), _createElementVNode("small", null, _toDisplayString(studentName(o)) + " · " + _toDisplayString(date(o.occurrence_date)) + " · " + _toDisplayString(label(o.kind)), 1)]), _createElementVNode("span", { class: _normalizeClass(["badge", o.status==='reviewed'?'active':'pending']) }, _toDisplayString(o.status==='reviewed'?'Revisada':'Aguardando revisão'), 3)]),
                  _createElementVNode("p", { class: "preserve-lines" }, _toDisplayString(o.description), 1),
                  (o.status==='draft' && state.selected.status==='open' && can('diary.write'))
                    ? (_openBlock(), _createElementBlock("button", {
                        key: 0,
                        type: "button",
                        class: "btn btn-secondary",
                        onClick: $event => (writeOccurrence(o))
                      }, _toDisplayString(can('diary.review')?'Editar ou revisar':'Editar ocorrência'), 9, ["onClick"]))
                    : _createCommentVNode("", true),
                  (o.status==='reviewed' && can('communications.send') && !state.writingMessage)
                    ? (_openBlock(), _createElementBlock("button", {
                        key: 1,
                        type: "button",
                        class: "btn btn-secondary",
                        onClick: $event => (prepareCommunication(o))
                      }, "Preparar comunicado", 8, ["onClick"]))
                    : _createCommentVNode("", true)
                ]))
              }), 128))]))], 64))
        : _createCommentVNode("", true),
      (state.selected && state.tab==='communications' && can('communications.send'))
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 14 }, [(state.writingMessage)
            ? (_openBlock(), _createElementBlock("section", {
                key: 0,
                class: "panel x-card diary-compose"
              }, [_createElementVNode("div", { class: "x-heading" }, [_createElementVNode("h2", null, "Comunicado no portal da família"), _createElementVNode("button", {
                type: "button",
                class: "btn btn-secondary",
                onClick: $event => {resetCommunication();discardDraft()}
              }, "Cancelar", 8, ["onClick"])]), _createElementVNode("form", {
                class: "x-form",
                onSubmit: _withModifiers($event => (save(sendCommunication)), ["prevent"])
              }, [
                _createElementVNode("div", { class: "x-grid" }, [_createElementVNode("label", null, [_createTextVNode("Estudante"), _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((state.communicationForm.enrollment_id) = $event),
                  onChange: loadCommunicationRecipients,
                  required: ""
                }, [_createElementVNode("option", { value: "" }, "Selecione"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.selected.roster||[], (r) => {
                  return (_openBlock(), _createElementBlock("option", {
                    key: r.enrollment_id,
                    value: r.enrollment_id
                  }, _toDisplayString(r.name) + " · " + _toDisplayString(r.number), 9, ["value"]))
                }), 128))], 40, ["onUpdate:modelValue", "onChange"]), [[_vModelSelect, state.communicationForm.enrollment_id]])]), _createElementVNode("label", null, [_createTextVNode("Período de referência"), _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((state.communicationForm.academic_period_id) = $event),
                  disabled: !!state.communicationForm.occurrence_id
                }, [_createElementVNode("option", { value: "" }, "Sem período específico"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(periodsFor(state.selected), (p) => {
                  return (_openBlock(), _createElementBlock("option", {
                    key: p.id,
                    value: p.id
                  }, _toDisplayString(p.name), 9, ["value"]))
                }), 128))], 8, ["onUpdate:modelValue", "disabled"]), [[_vModelSelect, state.communicationForm.academic_period_id]])]), _createElementVNode("label", null, [_createTextVNode("Ocorrência revisada (opcional)"), _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((state.communicationForm.occurrence_id) = $event),
                  onChange: communicationOccurrenceChanged,
                  disabled: !state.communicationForm.enrollment_id
                }, [_createElementVNode("option", { value: "" }, "Sem ocorrência vinculada"), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.occurrences.filter(x=>x.enrollment_id===state.communicationForm.enrollment_id&&x.status==='reviewed'), (o) => {
                  return (_openBlock(), _createElementBlock("option", {
                    key: o.id,
                    value: o.id
                  }, _toDisplayString(date(o.occurrence_date)) + " · " + _toDisplayString(o.title), 9, ["value"]))
                }), 128))], 40, ["onUpdate:modelValue", "onChange", "disabled"]), [[_vModelSelect, state.communicationForm.occurrence_id]])])]),
                (state.communicationForm.enrollment_id)
                  ? (_openBlock(), _createElementBlock("fieldset", {
                      key: 0,
                      class: "diary-checks"
                    }, [_createElementVNode("legend", null, "Responsáveis autorizados"), (state.loadingGuardians)
                      ? (_openBlock(), _createElementBlock("p", {
                          key: 0,
                          role: "status"
                        }, "Consultando vínculos…"))
                      : (state.recipientError)
                        ? (_openBlock(), _createElementBlock("p", {
                            key: 1,
                            class: "alert error",
                            role: "alert"
                          }, [_createTextVNode(_toDisplayString(state.recipientError) + " ", 1), _createElementVNode("button", {
                            type: "button",
                            onClick: loadCommunicationRecipients
                          }, "Tentar novamente", 8, ["onClick"])]))
                        : (!state.communicationRecipients.length)
                          ? (_openBlock(), _createElementBlock("p", {
                              key: 2,
                              role: "status"
                            }, "Nenhum responsável com acesso consentido e contato verificado para este estudante."))
                          : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(state.communicationRecipients, (recipient) => {
                      return (_openBlock(), _createElementBlock("label", {
                        key: recipient.guardian_link_id,
                        class: "x-check"
                      }, [_withDirectives(_createElementVNode("input", {
                        type: "checkbox",
                        value: recipient.guardian_link_id,
                        "onUpdate:modelValue": $event => ((state.communicationForm.recipient_guardian_link_ids) = $event)
                      }, null, 8, ["value", "onUpdate:modelValue"]), [[_vModelCheckbox, state.communicationForm.recipient_guardian_link_ids]]), _createTextVNode(_toDisplayString(recipient.name) + " · " + _toDisplayString(recipient.relationship) + " · " + _toDisplayString(recipient.portal_account_count) + " conta(s) ", 1)]))
                    }), 128))]))
                  : _createCommentVNode("", true),
                _createElementVNode("label", null, [_createTextVNode("Título"), _withDirectives(_createElementVNode("input", {
                  "onUpdate:modelValue": $event => ((state.communicationForm.title) = $event),
                  required: "",
                  minlength: "2",
                  maxlength: "160"
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.communicationForm.title]])]),
                _createElementVNode("label", null, [_createTextVNode("Mensagem"), _withDirectives(_createElementVNode("textarea", {
                  "onUpdate:modelValue": $event => ((state.communicationForm.message) = $event),
                  required: "",
                  minlength: "2",
                  maxlength: "8000",
                  rows: "4"
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.communicationForm.message]])]),
                _createElementVNode("div", { class: "diary-actions" }, [_createElementVNode("p", null, "Disponível só no portal dos responsáveis selecionados. Sem envio de e-mail ou WhatsApp."), _createElementVNode("button", {
                  class: "btn btn-primary",
                  disabled: state.loadingGuardians||!state.communicationForm.recipient_guardian_link_ids.length
                }, "Disponibilizar no portal", 8, ["disabled"])])
              ], 40, ["onSubmit"])]))
            : (_openBlock(), _createElementBlock("section", {
                key: 1,
                class: "panel x-card diary-history"
              }, [_createElementVNode("div", {
                class: "filter-bar review-toolbar",
                "data-workspace-filter": ""
              }, [
                _createElementVNode("label", { class: "search-field" }, [(_openBlock(), _createElementBlock("svg", {
                  class: "ui-icon",
                  "aria-hidden": "true"
                }, [_createElementVNode("use", { href: "/ui-icons.svg#search" })])), _withDirectives(_createElementVNode("input", {
                  type: "search",
                  "onUpdate:modelValue": $event => ((state.messageQuery) = $event),
                  "aria-label": "Buscar comunicado",
                  placeholder: "Aluno, responsável ou título…"
                }, null, 8, ["onUpdate:modelValue"]), [[_vModelText, state.messageQuery]])]),
                _withDirectives(_createElementVNode("select", {
                  "onUpdate:modelValue": $event => ((state.messageRead) = $event),
                  "aria-label": "Filtrar por leitura"
                }, [_createElementVNode("option", { value: "" }, "Todos os comunicados"), _createElementVNode("option", { value: "unread" }, "Não lidos"), _createElementVNode("option", { value: "read" }, "Lidos")], 8, ["onUpdate:modelValue"]), [[_vModelSelect, state.messageRead]]),
                _createElementVNode("small", { role: "status" }, _toDisplayString(matchingMessages.length) + " " + _toDisplayString(matchingMessages.length===1?'comunicado':'comunicados'), 1),
                _createElementVNode("button", {
                  type: "button",
                  class: "btn btn-primary review-refresh",
                  onClick: $event => (state.writingMessage=true)
                }, "Novo comunicado", 8, ["onClick"])
              ]), (!matchingMessages.length)
                ? (_openBlock(), _createElementBlock("p", {
                    key: 0,
                    class: "empty"
                  }, _toDisplayString(state.communications.length?'Nenhum comunicado corresponde à busca.':'Nenhum comunicado enviado por este diário.'), 1))
                : _createCommentVNode("", true), (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(matchingMessages, (item) => {
                return (_openBlock(), _createElementBlock("details", {
                  class: "diary-entry",
                  key: item.id
                }, [
                  _createElementVNode("summary", null, [_createElementVNode("span", null, [_createElementVNode("strong", null, _toDisplayString(item.title), 1), _createElementVNode("small", null, [_createTextVNode(_toDisplayString(item.student_name) + " · " + _toDisplayString(item.guardian_name) + " · " + _toDisplayString(date(item.sent_at)), 1), (item.academic_period_id)
                    ? (_openBlock(), _createElementBlock("span", { key: 0 }, " · " + _toDisplayString(state.periods.find(p=>p.id===item.academic_period_id)?.name||'Período'), 1))
                    : _createCommentVNode("", true)])]), _createElementVNode("span", { class: _normalizeClass(["badge", item.read_at?'active':'pending']) }, _toDisplayString(item.read_at?'Lido no portal':'Não lido'), 3)]),
                  (item.occurrence_title)
                    ? (_openBlock(), _createElementBlock("p", { key: 0 }, "Ocorrência vinculada a " + _toDisplayString(item.occurrence_title), 1))
                    : _createCommentVNode("", true),
                  _createElementVNode("p", { class: "preserve-lines" }, _toDisplayString(item.message), 1),
                  (item.read_at)
                    ? (_openBlock(), _createElementBlock("small", { key: 1 }, "Leitura em " + _toDisplayString(date(item.read_at)), 1))
                    : _createCommentVNode("", true)
                ]))
              }), 128))]))], 64))
        : _createCommentVNode("", true),
      _createElementVNode("details", { class: "diary-help" }, [_createElementVNode("summary", null, "Como usar o Diário"), _createElementVNode("ol", null, [
        _createElementVNode("li", null, [_createTextVNode("Em "), _createElementVNode("strong", null, "Configuração"), _createTextVNode(", cadastre períodos e componentes e abra o diário da turma.")]),
        _createElementVNode("li", null, "Selecione o diário, registre a aula e abra a chamada."),
        _createElementVNode("li", null, [_createTextVNode("Em "), _createElementVNode("strong", null, "Avaliações"), _createTextVNode(", lance os resultados. A coordenação define a regra e consolida o período.")]),
        _createElementVNode("li", null, "Preencha os demais registros e envie o diário para revisão antes do fechamento."),
        _createElementVNode("li", null, "As comunicações ficam disponíveis no portal para responsáveis com acesso autorizado.")
      ]), _createElementVNode("p", { class: "muted" }, [_createTextVNode("Alunos da chamada precisam estar matriculados na turma. "), (!props.teacherPortal)
        ? (_openBlock(), _createElementBlock("a", {
            key: 0,
            href: "#/help"
          }, "Consultar o guia de uso"))
        : (_openBlock(), _createElementBlock("span", { key: 1 }, "Em caso de divergência na lista, procure a Secretaria."))])])
    ], 40, ["onInput", "disabled"])], 8, ["aria-busy", "data-workspace-dirty"]))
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
