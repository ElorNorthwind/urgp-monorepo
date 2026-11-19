import {
  cn,
  selectVksSurveyFormState,
  selectVksSurveyFormValues,
  setSurveyFormState,
  setSurveyFormValuesEmpty,
  setSurveyFormValuesFromDto,
} from '@urgp/client/shared';
import { FormDialog, FormDialogProps } from '@urgp/client/widgets';
import {
  ManualSurveyResponse,
  housingConfig,
  manualSurveyResponseSchema,
} from '@urgp/shared/entities';
import { useSelector } from 'react-redux';
import { VksSurveyFormFieldArray } from './vksSurveyFormFieldArray';
import { useUpdateManualReport } from '../../api/vksApi';

type VksSurveyFormDialogProps = {
  className?: string;
};

const VksSurveyFormDialog = ({
  className,
}: VksSurveyFormDialogProps): JSX.Element | null => {
  const isEdit = useSelector(selectVksSurveyFormState) === 'edit';

  const dialogProps = {
    isEdit,
    entityType: 'case',
    dto: manualSurveyResponseSchema,
    valuesSelector: selectVksSurveyFormValues,
    stateSelector: selectVksSurveyFormState,
    stateDispatch: setSurveyFormState,
    valuesEmptyDispatch: setSurveyFormValuesEmpty,
    valuesDtoDispatch: setSurveyFormValuesFromDto,
    updateHook: useUpdateManualReport,
    // createHook: useUpdateManualReport,
    // deleteHook: useUpdateManualReport,
    FieldsArray: (props: any) => (
      <VksSurveyFormFieldArray
        {...props}
        config={housingConfig}
        popoverMinWidth="100px"
      />
    ),
    dialogWidth: '700px',
    className: cn(className),
    // createTitle: 'Заполнить анкету',
    editTitle: 'Анкета по консультации',
    // createDescription: 'Внесите данные о консультации',
    editDescription: 'Измените данные анкеты',
  } as unknown as FormDialogProps<ManualSurveyResponse>;

  return <FormDialog {...dialogProps} />;
};

export { VksSurveyFormDialog };
