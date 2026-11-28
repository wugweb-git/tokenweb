'use client'

import { AlignVerticalSpaceAround } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type LineHeightTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function LineHeightToken({
  icon: Icon = AlignVerticalSpaceAround,
  ...props
}: LineHeightTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { LineHeightToken, type LineHeightTokenProps }
